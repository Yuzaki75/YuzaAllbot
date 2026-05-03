const express = require('express');
const path = require('path');
const fs = require('fs');
const cookieParser = require('cookie-parser');
const database = require('./database');
const config = require('./config.json');

const app = express();
const PORT = 3000;
const OWNER_STATUS_CHANNEL = '1487514665398567144';
const OWNER_STATUS_FILE = path.join(__dirname, 'data', 'owner_status.json');

// Admin credentials (hardcoded for security - change these!)
const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'admin123'; // CHANGE THIS!
let adminSessions = {}; // Session storage
let discordClient = null; // Will be set from bot.js

// Owner status helper functions
function getOwnerStatus() {
  try {
    if (fs.existsSync(OWNER_STATUS_FILE)) {
      return JSON.parse(fs.readFileSync(OWNER_STATUS_FILE, 'utf8'));
    }
  } catch (error) {
    console.error('Error reading owner status:', error);
  }
  return {
    status: 'AVAILABLE',
    reason: 'Not specified',
    setBy: 'System',
    timestamp: Date.now()
  };
}

function saveOwnerStatus(status, reason, setBy) {
  try {
    const data = {
      status,
      reason,
      setBy,
      timestamp: Date.now()
    };
    fs.writeFileSync(OWNER_STATUS_FILE, JSON.stringify(data, null, 2));
    return data;
  } catch (error) {
    console.error('Error saving owner status:', error);
    throw error;
  }
}

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// Session middleware
const verifySession = (req, res, next) => {
  const sessionId = req.cookies?.sessionId;
  
  if (!sessionId || !adminSessions[sessionId]) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  // Check session expiration (24 hours)
  if (Date.now() - adminSessions[sessionId].createdAt > 24 * 60 * 60 * 1000) {
    delete adminSessions[sessionId];
    return res.status(401).json({ error: 'Session expired' });
  }
  
  next();
};

// ==================== LOGIN ====================
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  
  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    const sessionId = Math.random().toString(36).substring(7);
    adminSessions[sessionId] = {
      username,
      createdAt: Date.now()
    };
    
    res.cookie('sessionId', sessionId, { 
      httpOnly: true, 
      secure: false, // Set to true in production with HTTPS
      maxAge: 24 * 60 * 60 * 1000 
    });
    
    return res.json({ success: true, message: 'Logged in successfully' });
  }
  
  res.status(401).json({ error: 'Invalid credentials' });
});

app.post('/api/logout', (req, res) => {
  const sessionId = req.cookies?.sessionId;
  if (sessionId) {
    delete adminSessions[sessionId];
  }
  res.clearCookie('sessionId');
  res.json({ success: true, message: 'Logged out' });
});

// ==================== SERVE PAGES ====================
app.get('/', (req, res) => {
  const sessionId = req.cookies?.sessionId;
  if (sessionId && adminSessions[sessionId]) {
    return res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
  }
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// ==================== API ENDPOINTS ====================

// Get dashboard stats
app.get('/api/stats', verifySession, (req, res) => {
  try {
    const stats = {
      commandPrefix: config.commandPrefix || 'y!',
      guildIds: config.guildIds || [],
      enableWelcomeMessages: config.enableWelcomeMessages,
      enableSpamDetection: config.enableSpamDetection,
      uptimeServices: config.services ? config.services.length : 0
    };
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update prefix
app.post('/api/settings/prefix', verifySession, (req, res) => {
  try {
    const { prefix } = req.body;
    
    if (!prefix || prefix.length < 1 || prefix.length > 3) {
      return res.status(400).json({ error: 'Prefix must be 1-3 characters' });
    }
    
    config.commandPrefix = prefix;
    fs.writeFileSync(
      path.join(__dirname, 'config.json'),
      JSON.stringify(config, null, 2)
    );
    
    res.json({ success: true, message: `Prefix updated to ${prefix}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Toggle welcome messages
app.post('/api/settings/welcome', verifySession, (req, res) => {
  try {
    const { enabled } = req.body;
    
    config.enableWelcomeMessages = enabled;
    fs.writeFileSync(
      path.join(__dirname, 'config.json'),
      JSON.stringify(config, null, 2)
    );
    
    res.json({ success: true, message: `Welcome messages ${enabled ? 'enabled' : 'disabled'}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Toggle spam detection
app.post('/api/settings/spam', verifySession, (req, res) => {
  try {
    const { enabled } = req.body;
    
    config.enableSpamDetection = enabled;
    fs.writeFileSync(
      path.join(__dirname, 'config.json'),
      JSON.stringify(config, null, 2)
    );
    
    res.json({ success: true, message: `Spam detection ${enabled ? 'enabled' : 'disabled'}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get moderation logs
app.get('/api/moderation/logs', verifySession, (req, res) => {
  try {
    const guildId = req.query.guildId || config.guildIds[0];
    
    const mutes = database.getMutes(guildId);
    const warns = database.getWarns(guildId);
    
    const logs = [
      ...(mutes || []).map(m => ({
        type: 'MUTE',
        userId: m.userId,
        reason: m.reason,
        moderator: m.moderatorId,
        timestamp: m.createdAt,
        expires: m.expiresAt
      })),
      ...(warns || []).map(w => ({
        type: 'WARN',
        userId: w.userId,
        reason: w.reason,
        moderator: w.moderatorId,
        timestamp: w.createdAt,
        count: w.count
      }))
    ].sort((a, b) => b.timestamp - a.timestamp).slice(0, 50);
    
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Warn user
app.post('/api/moderation/warn', verifySession, (req, res) => {
  try {
    const { guildId, userId, reason } = req.body;
    
    if (!guildId || !userId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    database.warn(guildId, userId, 'DASHBOARD', reason || 'No reason provided');
    database.save();
    
    res.json({ success: true, message: 'User warned' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get guild info
app.get('/api/guilds', verifySession, (req, res) => {
  try {
    res.json({
      guilds: config.guildIds || [],
      selectedGuild: config.guildIds ? config.guildIds[0] : null
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get user stats
app.get('/api/users/stats', verifySession, (req, res) => {
  try {
    const userId = req.query.userId;
    
    if (!userId) {
      return res.status(400).json({ error: 'Missing userId' });
    }
    
    const stats = database.getStats(userId);
    const paidRoles = database.getPaidRoles(userId);
    
    res.json({
      stats: stats || { messages: 0, commands: 0, level: 0 },
      paidRoles: paidRoles || []
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Assign paid role
app.post('/api/premium/assign', verifySession, (req, res) => {
  try {
    const { userId, roleId, days } = req.body;
    
    if (!userId || !roleId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    const guildId = config.guildIds[0];
    database.assignPaidRole(userId, roleId, guildId, days || 30);
    database.save();
    
    res.json({ success: true, message: `Premium role assigned for ${days || 30} days` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== OWNER STATUS ====================

app.get('/api/status/owner', verifySession, (req, res) => {
  try {
    const status = getOwnerStatus();
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/status/available', verifySession, (req, res) => {
  try {
    const sessionId = req.cookies?.sessionId;
    const username = adminSessions[sessionId]?.username || 'Unknown Admin';
    
    const status = saveOwnerStatus('AVAILABLE', 'Owner is available', username);
    
    if (discordClient && discordClient.isReady()) {
      const channel = discordClient.channels.cache.get(OWNER_STATUS_CHANNEL);
      if (channel) {
        const { EmbedBuilder } = require('discord.js');
        const embed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle('🟢 Owner Status: AVAILABLE')
          .setDescription('The owner is currently available for business inquiries and support.')
          .addFields(
            { name: 'Status', value: '🟢 Available', inline: true },
            { name: 'Time', value: `<t:${Math.floor(Date.now() / 1000)}:T>`, inline: true },
            { name: 'Updated By', value: username, inline: false }
          )
          .setTimestamp();
        
        channel.send({ embeds: [embed] }).catch(err => console.error('Failed to send status:', err));
      }
    }
    
    res.json({ success: true, message: '✅ Owner status set to AVAILABLE', status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/status/busy', verifySession, (req, res) => {
  try {
    const { reason } = req.body;
    const sessionId = req.cookies?.sessionId;
    const username = adminSessions[sessionId]?.username || 'Unknown Admin';
    
    const status = saveOwnerStatus('BUSY', reason || 'Owner is busy', username);
    
    if (discordClient && discordClient.isReady()) {
      const channel = discordClient.channels.cache.get(OWNER_STATUS_CHANNEL);
      if (channel) {
        const { EmbedBuilder } = require('discord.js');
        const embed = new EmbedBuilder()
          .setColor('#ff6600')
          .setTitle('🟠 Owner Status: BUSY')
          .setDescription('The owner is currently busy and may not respond immediately.')
          .addFields(
            { name: 'Status', value: '🟠 Busy', inline: true },
            { name: 'Reason', value: reason || 'Not specified', inline: true },
            { name: 'Time', value: `<t:${Math.floor(Date.now() / 1000)}:T>`, inline: true },
            { name: 'Updated By', value: username, inline: false }
          )
          .setTimestamp();
        
        channel.send({ embeds: [embed] }).catch(err => console.error('Failed to send status:', err));
      }
    }
    
    res.json({ success: true, message: '✅ Owner status set to BUSY', status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// ==================== SALES MANAGEMENT ====================

// Get sales summary with extended stats
app.get('/api/sales/summary', verifySession, (req, res) => {
  try {
    const sales = database.getSales ? database.getSales() : [];
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const totalRevenue = sales.reduce((sum, sale) => sum + parseFloat(sale.amount || 0), 0);

    const monthSales = sales.filter(sale => {
      const saleDate = new Date(sale.date);
      return saleDate.getMonth() === currentMonth && saleDate.getFullYear() === currentYear;
    });
    const monthRevenue = monthSales.reduce((sum, sale) => sum + parseFloat(sale.amount || 0), 0);
    const avgSale = sales.length > 0 ? totalRevenue / sales.length : 0;

    // Count by status
    const completedSales = sales.filter(s => (s.status || 'completed') === 'completed').length;
    const pendingSales = sales.filter(s => s.status === 'pending').length;
    const cancelledSales = sales.filter(s => s.status === 'cancelled').length;

    // Payment method breakdown
    const paymentMethods = {};
    sales.forEach(sale => {
      const method = sale.paymentMethod || 'Unknown';
      paymentMethods[method] = (paymentMethods[method] || 0) + 1;
    });

    res.json({
      totalRevenue,
      totalSales: sales.length,
      monthRevenue,
      avgSale,
      completedSales,
      pendingSales,
      cancelledSales,
      paymentMethods
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get monthly revenue trend (last 6 months)
app.get('/api/sales/trend', verifySession, (req, res) => {
  try {
    const sales = database.getSales ? database.getSales() : [];
    const now = new Date();
    const months = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleString('default', { month: 'short', year: '2-digit' });
      const m = d.getMonth();
      const y = d.getFullYear();

      const monthRevenue = sales
        .filter(sale => {
          const sd = new Date(sale.date);
          return sd.getMonth() === m && sd.getFullYear() === y;
        })
        .reduce((sum, sale) => sum + parseFloat(sale.amount || 0), 0);

      const monthCount = sales.filter(sale => {
        const sd = new Date(sale.date);
        return sd.getMonth() === m && sd.getFullYear() === y;
      }).length;

      months.push({ label, revenue: monthRevenue, count: monthCount });
    }

    res.json(months);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get top products
app.get('/api/sales/top-products', verifySession, (req, res) => {
  try {
    const sales = database.getSales ? database.getSales() : [];
    const products = {};

    sales.forEach(sale => {
      const product = sale.product || 'Unknown';
      if (!products[product]) {
        products[product] = { name: product, count: 0, revenue: 0 };
      }
      products[product].count++;
      products[product].revenue += parseFloat(sale.amount || 0);
    });

    const sorted = Object.values(products)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    res.json(sorted);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get sales list with pagination
app.get('/api/sales/list', verifySession, (req, res) => {
  try {
    let sales = database.getSales ? database.getSales() : [];
    const { customer, month, status, page = 1, limit = 10 } = req.query;

    if (customer) {
      sales = sales.filter(sale =>
        (sale.customerName || '').toLowerCase().includes(customer.toLowerCase()) ||
        (sale.customerEmail || '').toLowerCase().includes(customer.toLowerCase()) ||
        (sale.customerId || '').toLowerCase().includes(customer.toLowerCase())
      );
    }

    if (month !== undefined && month !== '') {
      const targetMonth = parseInt(month);
      sales = sales.filter(sale => new Date(sale.date).getMonth() === targetMonth);
    }

    if (status && status !== '') {
      sales = sales.filter(sale => (sale.status || 'completed') === status);
    }

    // Sort by date descending
    sales.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Pagination
    const total = sales.length;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const start = (pageNum - 1) * limitNum;
    const paginated = sales.slice(start, start + limitNum);

    res.json({
      sales: paginated,
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new sale
app.post('/api/sales/create', verifySession, (req, res) => {
  try {
    const { customerId, customerName, customerEmail, product, amount, paymentMethod, notes, date, status } = req.body;

    if (!product || !amount) {
      return res.status(400).json({ error: 'Product and amount are required' });
    }

    if (isNaN(parseFloat(amount)) || parseFloat(amount) < 0) {
      return res.status(400).json({ error: 'Amount must be a positive number' });
    }

    const sessionId = req.cookies?.sessionId;
    const sale = {
      saleId: `SALE_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
      customerId: customerId || '',
      customerName: customerName || 'Unknown',
      customerEmail: customerEmail || '',
      product,
      amount: parseFloat(amount),
      paymentMethod: paymentMethod || 'Unknown',
      notes: notes || '',
      status: status || 'completed',
      date: date || new Date().toISOString(),
      recordedBy: adminSessions[sessionId]?.username || 'Admin',
      recordedAt: new Date().toISOString()
    };

    if (database.addSale) {
      database.addSale(sale);
    }

    res.json({ success: true, message: '✅ Sale recorded successfully', sale });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update sale status
app.patch('/api/sales/update/:id', verifySession, (req, res) => {
  try {
    const saleId = req.params.id;
    const { status, notes } = req.body;

    const sales = database.getSales ? database.getSales() : [];
    const saleIndex = sales.findIndex(s => s.saleId === saleId);

    if (saleIndex === -1) {
      return res.status(404).json({ error: 'Sale not found' });
    }

    // Update fields
    if (status) sales[saleIndex].status = status;
    if (notes !== undefined) sales[saleIndex].notes = notes;
    sales[saleIndex].updatedAt = new Date().toISOString();

    // Re-save all sales via delete + re-add approach
    if (database.deleteSale && database.addSale) {
      database.deleteSale(saleId);
      database.addSale(sales[saleIndex]);
    }

    res.json({ success: true, message: '✅ Sale updated', sale: sales[saleIndex] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete sale
app.delete('/api/sales/delete/:id', verifySession, (req, res) => {
  try {
    const saleId = req.params.id;

    if (database.deleteSale) {
      database.deleteSale(saleId);
    }

    res.json({ success: true, message: '✅ Sale deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Export sales as CSV
app.get('/api/sales/export', verifySession, (req, res) => {
  try {
    const sales = database.getSales ? database.getSales() : [];

    const headers = ['Sale ID', 'Date', 'Customer Name', 'Customer Email', 'Customer ID', 'Product', 'Amount', 'Payment Method', 'Status', 'Notes'];
    const rows = sales.map(sale => [
      sale.saleId || '',
      sale.date ? new Date(sale.date).toLocaleDateString() : '',
      (sale.customerName || '').replace(/,/g, ';'),
      (sale.customerEmail || '').replace(/,/g, ';'),
      sale.customerId || '',
      (sale.product || '').replace(/,/g, ';'),
      parseFloat(sale.amount || 0).toFixed(2),
      (sale.paymentMethod || '').replace(/,/g, ';'),
      sale.status || 'completed',
      (sale.notes || '').replace(/,/g, ';').replace(/\n/g, ' ')
    ]);

    const csv = [headers, ...rows].map(row => row.join(',')).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="sales_export_${Date.now()}.csv"`);
    res.send(csv);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single sale detail
app.get('/api/sales/detail/:id', verifySession, (req, res) => {
  try {
    const saleId = req.params.id;
    const sales = database.getSales ? database.getSales() : [];
    const sale = sales.find(s => s.saleId === saleId);

    if (!sale) {
      return res.status(404).json({ error: 'Sale not found' });
    }

    res.json(sale);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== START SERVER ====================
function startDashboard() {
  app.listen(PORT, () => {
    console.log(`✅ Admin Dashboard running on http://localhost:${PORT}`);
    console.log(`📊 Default credentials: ${ADMIN_USERNAME} / ${ADMIN_PASSWORD}`);
    console.log(`⚠️  CHANGE THE DEFAULT PASSWORD IN dashboard.js!`);
  });
}

module.exports = { app, startDashboard, setDiscordClient: (client) => { discordClient = client; } };
