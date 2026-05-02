const fs = require('fs');
const path = require('path');

// Unique ID Generator
function generateUniqueId(prefix = '') {
  return `${prefix}${Date.now()}_${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
}

// JSON-based Database (Zero native dependencies!)
class BotDatabase {
  constructor() {
    this.userStats = new Map();
    this.userMessages = new Map();
    this.warnings = new Map();
    this.reviews = new Map();
    this.reviewId = 0;
    this.notes = new Map();
    this.guildSettings = new Map();
    this.badges = new Map();
    this.tickets = new Map();
    this.ticketCounter = 0;
    this.ticketPanels = new Map();
    this.polls = new Map();
    this.pollId = 0;
    this.userProfiles = new Map();
    this.logs = [];
    this.mutes = new Map();
    this.announcements = new Map();
    this.announcementId = 0;
    this.giveaways = new Map();
    this.giveawayId = 0;
    this.suggestions = new Map();
    this.suggestionId = 0;
    this.cases = new Map();
    this.caseId = 0;
    this.appeals = new Map();
    this.appealId = 0;
    this.joinLogs = [];
    this.paidRoles = new Map(); // Track paid role assignments: userId => { roleId, guildId, expiresAt }
    this.sales = []; // Store sales records

    // Database file paths
    this.dataDir = path.join(__dirname, 'data');
    this.dbFile = path.join(this.dataDir, 'database.json');
    
    // Create data directory if it doesn't exist
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }

    console.log('✅ Connected to JSON database');
    this.initializeDatabase();
    this.load();

    // Auto-save every 60 seconds
    this.autoSaveInterval = setInterval(() => this.save(), 60000);
  }

  initializeDatabase() {
    // Create default database.json if it doesn't exist
    if (!fs.existsSync(this.dbFile)) {
      const defaultData = {
        userStats: {},
        badges: {},
        userProfiles: {},
        guildSettings: {},
        tickets: {},
        ticketPanels: {},
        ticketCounter: 0,
        polls: {},
        reviews: {},
        warnings: {},
        notes: {},
        mutes: {},
        announcements: {},
        announcementId: 0,
        giveaways: {},
        giveawayId: 0,
        suggestions: {},
        suggestionId: 0,
        cases: {},
        caseId: 0,
        appeals: {},
        appealId: 0,
        joinLogs: [],
        logs: [],
        paidRoles: {},
        sales: []
      };
      fs.writeFileSync(this.dbFile, JSON.stringify(defaultData, null, 2));
      console.log('📝 Database file created');
    }
  }

  // Save data to JSON file
  save() {
    try {
      const data = {
        userStats: Object.fromEntries(this.userStats),
        badges: Object.fromEntries(this.badges),
        userProfiles: Object.fromEntries(this.userProfiles),
        guildSettings: Object.fromEntries(this.guildSettings),
        tickets: Object.fromEntries(this.tickets),
        ticketPanels: Object.fromEntries(this.ticketPanels),
        ticketCounter: this.ticketCounter,
        polls: Object.fromEntries(this.polls),
        reviews: Object.fromEntries(this.reviews),
        warnings: Object.fromEntries(this.warnings),
        notes: Object.fromEntries(this.notes),
        mutes: Object.fromEntries(this.mutes),
        announcements: Object.fromEntries(this.announcements),
        announcementId: this.announcementId,
        giveaways: Object.fromEntries(this.giveaways),
        giveawayId: this.giveawayId,
        suggestions: Object.fromEntries(this.suggestions),
        suggestionId: this.suggestionId,
        cases: Object.fromEntries(this.cases),
        caseId: this.caseId,
        appeals: Object.fromEntries(this.appeals),
        appealId: this.appealId,
        joinLogs: this.joinLogs,
        logs: this.logs,
        paidRoles: Object.fromEntries(this.paidRoles),
        sales: this.sales
      };

      fs.writeFileSync(this.dbFile, JSON.stringify(data, null, 2));
      console.log('💾 Database saved');
    } catch (err) {
      console.error('❌ Error saving database:', err.message);
    }
  }

  // Load data from JSON file
  load() {
    try {
      if (!fs.existsSync(this.dbFile)) {
        console.log('📂 No database file found, starting fresh');
        return;
      }

      const data = JSON.parse(fs.readFileSync(this.dbFile, 'utf8'));

      if (data.userStats) {
        Object.entries(data.userStats).forEach(([id, stats]) => {
          this.userStats.set(id, stats);
        });
      }

      if (data.badges) {
        Object.entries(data.badges).forEach(([id, badges]) => {
          this.badges.set(id, badges);
        });
      }

      if (data.userProfiles) {
        Object.entries(data.userProfiles).forEach(([id, profile]) => {
          this.userProfiles.set(id, profile);
        });
      }

      if (data.guildSettings) {
        Object.entries(data.guildSettings).forEach(([id, settings]) => {
          this.guildSettings.set(id, settings);
        });
      }

      if (data.tickets) {
        Object.entries(data.tickets).forEach(([id, ticket]) => {
          this.tickets.set(id, ticket);
        });
      }

      if (data.ticketPanels) {
        Object.entries(data.ticketPanels).forEach(([id, panel]) => {
          this.ticketPanels.set(id, panel);
        });
      }

      if (data.ticketCounter) {
        this.ticketCounter = data.ticketCounter;
      }

      if (data.polls) {
        Object.entries(data.polls).forEach(([id, poll]) => {
          this.polls.set(id, poll);
        });
      }

      if (data.reviews) {
        Object.entries(data.reviews).forEach(([id, review]) => {
          this.reviews.set(id, review);
        });
      }

      if (data.warnings) {
        Object.entries(data.warnings).forEach(([id, warning]) => {
          this.warnings.set(id, warning);
        });
      }

      if (data.notes) {
        Object.entries(data.notes).forEach(([id, note]) => {
          this.notes.set(id, note);
        });
      }

      if (data.logs) {
        this.logs = data.logs;
      }

      if (data.mutes) {
        Object.entries(data.mutes).forEach(([id, mute]) => {
          this.mutes.set(id, mute);
        });
      }

      if (data.announcements) {
        Object.entries(data.announcements).forEach(([id, announcement]) => {
          this.announcements.set(id, announcement);
        });
      }

      if (data.announcementId) {
        this.announcementId = data.announcementId;
      }

      if (data.giveaways) {
        Object.entries(data.giveaways).forEach(([id, giveaway]) => {
          this.giveaways.set(parseInt(id), giveaway);
        });
      }

      if (data.giveawayId) {
        this.giveawayId = data.giveawayId;
      }

      if (data.suggestions) {
        Object.entries(data.suggestions).forEach(([id, suggestion]) => {
          this.suggestions.set(parseInt(id), suggestion);
        });
      }

      if (data.suggestionId) {
        this.suggestionId = data.suggestionId;
      }

      if (data.cases) {
        Object.entries(data.cases).forEach(([id, caseData]) => {
          this.cases.set(parseInt(id), caseData);
        });
      }

      if (data.caseId) {
        this.caseId = data.caseId;
      }

      if (data.appeals) {
        Object.entries(data.appeals).forEach(([id, appeal]) => {
          this.appeals.set(parseInt(id), appeal);
        });
      }

      if (data.appealId) {
        this.appealId = data.appealId;
      }

      if (data.joinLogs) {
        this.joinLogs = data.joinLogs;
      }

      if (data.paidRoles) {
        Object.entries(data.paidRoles).forEach(([userId, roleData]) => {
          this.paidRoles.set(userId, roleData);
        });
      }

      if (data.sales) {
        this.sales = Array.isArray(data.sales) ? data.sales : [];
      }

      console.log('📂 Database loaded from JSON');
    } catch (err) {
      console.error('❌ Error loading database:', err.message);
    }
  }

  // User Stats Methods
  addMessage(userId) {
    if (!this.userMessages.has(userId)) {
      this.userMessages.set(userId, []);
    }
    const messages = this.userMessages.get(userId);
    messages.push(Date.now());
    if (messages.length > 100) messages.shift();
  }

  getRecentMessages(userId, timeWindow) {
    const messages = this.userMessages.get(userId) || [];
    const now = Date.now();
    return messages.filter(t => now - t < timeWindow);
  }

  addStat(userId, stat, value = 1) {
    if (!this.userStats.has(userId)) {
      this.userStats.set(userId, { messages: 0, commands: 0, joinedAt: new Date() });
    }
    const stats = this.userStats.get(userId);
    if (stat === 'messages') stats.messages += value;
    if (stat === 'commands') stats.commands += value;
  }

  getStats(userId) {
    return this.userStats.get(userId) || { messages: 0, commands: 0, joinedAt: new Date() };
  }

  getAllStats() {
    return this.userStats;
  }

  // Warning Methods
  addWarning(userId, reason) {
    if (!this.warnings.has(userId)) {
      this.warnings.set(userId, []);
    }
    this.warnings.get(userId).push({ reason, date: new Date().toISOString() });
  }

  getWarnings(userId) {
    return this.warnings.get(userId) || [];
  }

  clearWarnings(userId) {
    this.warnings.delete(userId);
  }

  // Review Methods
  addReview(serviceName, userId, username, rating, comment) {
    const id = ++this.reviewId;
    this.reviews.set(id, { serviceName, userId, username, rating, comment, date: new Date().toISOString() });
    return id;
  }

  getServiceReviews(serviceName) {
    return Array.from(this.reviews.values()).filter(r => r.serviceName === serviceName);
  }

  getUserReviews(userId) {
    return Array.from(this.reviews.values()).filter(r => r.userId === userId);
  }

  deleteReview(reviewId, userId) {
    const review = this.reviews.get(reviewId);
    if (review && review.userId === userId) {
      this.reviews.delete(reviewId);
      return true;
    }
    return false;
  }

  getAverageRating(serviceName) {
    const reviews = this.getServiceReviews(serviceName);
    if (reviews.length === 0) return 0;
    return reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  }

  // Notes Methods
  addNote(userId, note) {
    if (!this.notes.has(userId)) {
      this.notes.set(userId, []);
    }
    this.notes.get(userId).push({ text: note, date: new Date().toISOString() });
  }

  getNotes(userId) {
    return this.notes.get(userId) || [];
  }

  // Badge Methods
  addBadge(userId, badgeId, badgeName) {
    if (!this.badges.has(userId)) {
      this.badges.set(userId, []);
    }
    const badges = this.badges.get(userId);
    if (!badges.find(b => b.id === badgeId)) {
      badges.push({ id: badgeId, name: badgeName, earnedAt: new Date().toISOString() });
    }
  }

  getUserBadges(userId) {
    return this.badges.get(userId) || [];
  }

  // Ticket Methods
  createTicket(guildId, userId, reason, selectedPlan = null) {
    const ticketId = generateUniqueId('ticket_');
    this.ticketCounter++;
    const ticket = {
      id: ticketId,
      number: this.ticketCounter,
      guildId,
      userId,
      reason,
      selectedPlan: selectedPlan,
      status: 'open',
      messages: [],
      channelId: null,
      claimedBy: null,
      locked: false,
      createdAt: new Date().toISOString(),
      closedAt: null
    };
    this.tickets.set(ticketId, ticket);
    return ticketId;
  }

  getTicket(ticketId) {
    return this.tickets.get(ticketId);
  }

  getGuildTickets(guildId) {
    return Array.from(this.tickets.values()).filter(t => t.guildId === guildId);
  }

  getOpenTickets(guildId) {
    return this.getGuildTickets(guildId).filter(t => t.status === 'open');
  }

  getUserTickets(userId) {
    return Promise.resolve(Array.from(this.tickets.values()).filter(t => t.userId === userId));
  }

  closeTicket(ticketId) {
    const ticket = this.tickets.get(ticketId);
    if (ticket) {
      ticket.status = 'closed';
      ticket.closedAt = new Date().toISOString();
    }
    return ticket;
  }

  lockTicket(ticketId) {
    const ticket = this.tickets.get(ticketId);
    if (ticket) {
      ticket.locked = true;
    }
    return ticket;
  }

  claimTicket(ticketId, moderatorId) {
    const ticket = this.tickets.get(ticketId);
    if (ticket) {
      ticket.claimedBy = moderatorId;
      ticket.status = 'claimed';
    }
    return ticket;
  }

  updateTicketChannel(ticketId, channelId) {
    const ticket = this.tickets.get(ticketId);
    if (ticket) {
      ticket.channelId = channelId;
    }
    return ticket;
  }

  updateTicketLock(ticketId, locked) {
    const ticket = this.tickets.get(ticketId);
    if (ticket) {
      ticket.locked = locked;
    }
    return ticket;
  }

  updateTicketClaim(ticketId, moderatorId) {
    const ticket = this.tickets.get(ticketId);
    if (ticket) {
      ticket.claimedBy = moderatorId;
      ticket.status = 'claimed';
    }
    return ticket;
  }

  addTicketMessage(ticketId, userId, message) {
    const ticket = this.tickets.get(ticketId);
    if (ticket) {
      if (!ticket.messages) ticket.messages = [];
      ticket.messages.push({ userId, message, timestamp: new Date().toISOString() });
    }
  }

  // Ticket Panel Methods
  saveTicketPanel(guildId, channelId, messageId) {
    this.ticketPanels.set(guildId, { channelId, messageId, createdAt: new Date().toISOString() });
  }

  getTicketPanel(guildId) {
    return this.ticketPanels.get(guildId);
  }

  // Poll Methods
  createPoll(guildId, channelId, question, options, duration) {
    const pollId = generateUniqueId('poll_');
    const poll = {
      id: pollId,
      guildId,
      channelId,
      question,
      options: options.map(o => ({ text: o, votes: [] })),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + duration * 1000).toISOString(),
      status: 'active'
    };
    this.polls.set(pollId, poll);
    return pollId;
  }

  getPoll(pollId) {
    return this.polls.get(pollId);
  }

  votePoll(pollId, optionIndex, userId) {
    const poll = this.polls.get(pollId);
    if (poll && poll.options[optionIndex]) {
      if (!poll.options[optionIndex].votes.includes(userId)) {
        poll.options[optionIndex].votes.push(userId);
      }
      return true;
    }
    return false;
  }

  // Guild Settings Methods
  setGuildSetting(guildId, setting, value) {
    if (!this.guildSettings.has(guildId)) {
      this.guildSettings.set(guildId, {});
    }
    this.guildSettings.get(guildId)[setting] = value;
  }

  getGuildSetting(guildId, setting) {
    return this.guildSettings.get(guildId)?.[setting];
  }

  getGuildSettings(guildId) {
    return this.guildSettings.get(guildId) || {};
  }

  // User Profile Methods
  setUserProfile(userId, profile) {
    this.userProfiles.set(userId, { ...profile, createdAt: new Date().toISOString() });
  }

  getUserProfile(userId) {
    return this.userProfiles.get(userId);
  }

  // Logging Methods
  addLog(type, userId, action, details) {
    this.logs.push({
      type,
      userId,
      action,
      details,
      timestamp: new Date().toISOString()
    });
    if (this.logs.length > 1000) {
      this.logs.shift();
    }
  }

  getLogs(userId, limit = 50) {
    return this.logs.filter(l => l.userId === userId).slice(-limit);
  }

  // Command Statistics Methods
  recordCommand(guildId, commandName, userId, executionTime) {
    this.logs.push({
      type: 'command',
      userId,
      action: commandName,
      details: { guildId, executionTime },
      timestamp: new Date().toISOString()
    });
    if (this.logs.length > 1000) {
      this.logs.shift();
    }
  }

  getCommandStats(guildId, limit = 20) {
    const stats = {};
    this.logs
      .filter(l => l.type === 'command' && l.details?.guildId === guildId)
      .forEach(l => {
        stats[l.action] = (stats[l.action] || 0) + 1;
      });
    const result = Object.entries(stats)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([name, count]) => ({ name, count }));
    return Promise.resolve(result);
  }

  // Ticket Import Method
  async loadTicketsFromDatabase() {
    return this.tickets;
  }

  importTickets(ticketsData, guildId) {
    const results = {
      imported: 0,
      failed: 0,
      errors: [],
      details: []
    };

    try {
      const ticketArray = Array.isArray(ticketsData) ? ticketsData : [ticketsData];

      ticketArray.forEach((oldTicket, index) => {
        try {
          const ticketId = generateUniqueId('IMPORTED_TICKET_');
          this.ticketCounter++;
          
          const ticket = {
            id: ticketId,
            number: this.ticketCounter,
            guildId,
            userId: oldTicket.userId || oldTicket.user_id || oldTicket.author,
            reason: oldTicket.reason || oldTicket.subject || 'Imported Ticket',
            status: oldTicket.status || 'open',
            messages: [],
            channelId: oldTicket.channelId || null,
            claimedBy: oldTicket.claimedBy || null,
            locked: oldTicket.locked || false,
            createdAt: oldTicket.createdAt || new Date().toISOString(),
            closedAt: oldTicket.closedAt || null
          };

          this.tickets.set(ticketId, ticket);
          results.imported++;
          results.details.push({
            oldId: oldTicket.id || `unknown_${index}`,
            newId: ticketId,
            number: this.ticketCounter
          });
        } catch (err) {
          results.failed++;
          results.errors.push(`Ticket ${index + 1}: ${err.message}`);
        }
      });

      return results;
    } catch (err) {
      results.errors.push(`Import failed: ${err.message}`);
      return results;
    }
  }

  // Mute System Methods
  createMute(guildId, userId, moderatorId, reason, duration, muteRoleId) {
    const muteId = generateUniqueId('MUTE_');
    const mute = {
      muteId,
      guildId,
      userId,
      moderatorId,
      reason,
      duration,
      muteRoleId,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + duration).toISOString(),
      status: 'active'
    };
    this.mutes.set(muteId, mute);
    return muteId;
  }

  getActiveMutes(guildId) {
    const now = new Date();
    const result = Array.from(this.mutes.values()).filter(m => 
      m.guildId === guildId && 
      m.status === 'active' && 
      new Date(m.expiresAt) > now
    );
    return Promise.resolve(result);
  }

  removeMute(muteId) {
    const mute = this.mutes.get(muteId);
    if (mute) {
      mute.status = 'expired';
      return true;
    }
    return false;
  }

  getMute(muteId) {
    return this.mutes.get(muteId);
  }

  // Announcement System Methods
  createAnnouncement(guildId, channelId, title, description, content, scheduledFor, createdBy) {
    const announcementId = generateUniqueId('ANN_');
    const announcement = {
      announcementId,
      guildId,
      channelId,
      title,
      description,
      content,
      scheduledFor,
      createdBy,
      createdAt: new Date().toISOString(),
      sentAt: null,
      status: 'scheduled'
    };
    this.announcements.set(announcementId, announcement);
    return announcementId;
  }

  getScheduledAnnouncements() {
    const now = new Date();
    const result = Array.from(this.announcements.values()).filter(a => 
      a.status === 'scheduled' && 
      new Date(a.scheduledFor) <= now
    );
    return Promise.resolve(result);
  }

  markAnnouncementSent(announcementId) {
    const announcement = this.announcements.get(announcementId);
    if (announcement) {
      announcement.status = 'sent';
      announcement.sentAt = new Date().toISOString();
      return true;
    }
    return false;
  }

  getAnnouncement(announcementId) {
    return this.announcements.get(announcementId);
  }

  // Additional missing methods
  clearNotes(userId) {
    this.notes.delete(userId);
  }

  getUserLogs(userId) {
    return this.logs.filter(l => l.userId === userId);
  }

  // Giveaway Methods
  createGiveaway(prize, durationMs, winnersCount, hostId, channelId, messageId) {
    this.giveawayId++;
    const giveaway = {
      id: this.giveawayId,
      prize,
      participants: [],
      winnersCount,
      hostId,
      channelId,
      messageId,
      endsAt: Date.now() + durationMs,
      completed: false
    };
    this.giveaways.set(this.giveawayId, giveaway);
    return this.giveawayId;
  }

  getGiveaway(giveawayId) {
    return this.giveaways.get(giveawayId);
  }

  joinGiveaway(giveawayId, userId) {
    const giveaway = this.giveaways.get(giveawayId);
    if (!giveaway) return false;
    if (!giveaway.participants.includes(userId)) {
      giveaway.participants.push(userId);
      return true;
    }
    return false;
  }

  // Suggestion Methods
  addSuggestion(userId, username, content) {
    this.suggestionId++;
    const suggestion = {
      id: this.suggestionId,
      userId,
      username,
      content,
      timestamp: new Date().toISOString(),
      status: 'pending'
    };
    this.suggestions.set(this.suggestionId, suggestion);
    return this.suggestionId;
  }

  getAllSuggestions() {
    return Array.from(this.suggestions.values());
  }

  // Guild Settings - Additional methods
  setGuildPrefix(guildId, prefix) {
    if (!this.guildSettings.has(guildId)) {
      this.guildSettings.set(guildId, {});
    }
    this.guildSettings.get(guildId).prefix = prefix;
  }

  setGuildWelcome(guildId, enabled, channelId, message) {
    if (!this.guildSettings.has(guildId)) {
      this.guildSettings.set(guildId, {});
    }
    const settings = this.guildSettings.get(guildId);
    settings.welcomeEnabled = enabled;
    settings.welcomeChannel = channelId;
    settings.welcomeMessage = message;
  }

  setAutoRole(guildId, roleId) {
    if (!this.guildSettings.has(guildId)) {
      this.guildSettings.set(guildId, {});
    }
    this.guildSettings.get(guildId).autoRole = roleId;
  }

  // Additional command settings
  setCommandEnabled(guildId, commandName, enabled) {
    if (!this.guildSettings.has(guildId)) {
      this.guildSettings.set(guildId, {});
    }
    if (!this.guildSettings.get(guildId).commands) {
      this.guildSettings.get(guildId).commands = {};
    }
    this.guildSettings.get(guildId).commands[commandName] = enabled;
  }

  // Profile Updates
  updateUserProfile(userId, updates) {
    const profile = this.getUserProfile(userId);
    if (profile) {
      Object.assign(profile, updates);
    } else {
      this.userProfiles.set(userId, { ...updates, createdAt: new Date().toISOString() });
    }
  }

  // Case management (for moderation)
  createCase(guildId, userId, moderatorId, action, reason, duration = null) {
    this.caseId++;
    const caseData = {
      id: this.caseId,
      guildId,
      userId,
      moderatorId,
      action,
      reason,
      duration,
      createdAt: new Date().toISOString(),
      expiresAt: duration ? new Date(Date.now() + duration).toISOString() : null
    };
    this.cases.set(this.caseId, caseData);
    return this.caseId;
  }

  getCase(caseId) {
    return Promise.resolve(this.cases.get(caseId));
  }

  // Appeal management
  createAppeal(guildId, userId, banReason, appealMessage) {
    this.appealId++;
    const appeal = {
      id: this.appealId,
      guildId,
      userId,
      banReason,
      appealMessage,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    this.appeals.set(this.appealId, appeal);
    return this.appealId;
  }

  // Ticket Panel
  saveTicketPanel(guildId, channelId, messageId) {
    this.ticketPanels.set(guildId, { guildId, channelId, messageId, createdAt: new Date().toISOString() });
  }

  createTicketPanel(guildId, channelId, messageId) {
    this.saveTicketPanel(guildId, channelId, messageId);
  }

  // Imported tickets
  getImportedTicketsForChannelRecreation(guildId, hasChannelData = true) {
    return Array.from(this.tickets.values()).filter(t => t.guildId === guildId);
  }

  // Join tracking for raid protection
  logJoin(guildId, userId, accountAge) {
    const flagged = accountAge < 3600000 ? 1 : 0;
    this.joinLogs.push({
      guildId,
      userId,
      accountAge,
      flagged,
      timestamp: new Date().toISOString()
    });
    if (this.joinLogs.length > 10000) {
      this.joinLogs.shift();
    }
  }

  getSuspiciousJoins(guildId, minutes = 5) {
    const timeAgo = Date.now() - (minutes * 60000);
    return this.joinLogs.filter(j => 
      j.guildId === guildId && 
      j.flagged === 1 && 
      new Date(j.timestamp).getTime() > timeAgo
    );
  }

  // Database path for backups
  get dbPath() {
    return this.dbFile;
  }

  logBackup(backupName, backupPath, filesCount, backupSize) {
    this.logs.push({
      type: 'backup',
      userId: 'system',
      action: 'backup',
      details: { backupName, backupPath, filesCount, backupSize },
      timestamp: new Date().toISOString()
    });
  }

  // Paid Roles Methods - Support multiple roles per user (one per guild)
  assignPaidRole(userId, roleId, guildId, durationDays = 30) {
    const expiresAt = Date.now() + (durationDays * 24 * 60 * 60 * 1000);
    
    // Create composite key for user + guild
    const key = `${userId}_${guildId}`;
    
    this.paidRoles.set(key, {
      userId,
      roleId,
      guildId,
      expiresAt,
      assignedAt: Date.now()
    });
  }

  getPaidRole(userId, guildId) {
    const key = `${userId}_${guildId}`;
    return this.paidRoles.get(key);
  }

  removePaidRole(userId, guildId) {
    const key = `${userId}_${guildId}`;
    this.paidRoles.delete(key);
  }

  getExpiredPaidRoles() {
    const now = Date.now();
    return Array.from(this.paidRoles.entries())
      .filter(([_, roleData]) => roleData.expiresAt <= now)
      .map(([key, roleData]) => roleData);
  }

  cleanupExpiredPaidRoles() {
    const expired = this.getExpiredPaidRoles();
    expired.forEach(roleData => {
      this.removePaidRole(roleData.userId, roleData.guildId);
    });
    return expired;
  }

  // Get all paid roles for a user across all guilds
  getPaidRoles(userId) {
    return Array.from(this.paidRoles.values())
      .filter(role => role.userId === userId);
  }

  // Renew/extend a paid role expiration
  renewPaidRole(userId, roleId, guildId, newExpirationDate) {
    const key = `${userId}_${guildId}`;
    const currentRole = this.paidRoles.get(key);
    if (currentRole && currentRole.roleId === roleId) {
      this.paidRoles.set(key, {
        ...currentRole,
        expiresAt: newExpirationDate instanceof Date ? newExpirationDate.getTime() : newExpirationDate
      });
      return true;
    }
    return false;
  }

  // Sales management
  getSales() {
    return this.sales || [];
  }

  addSale(saleData) {
    if (!this.sales) this.sales = [];
    this.sales.push(saleData);
    this.save();
    return saleData;
  }

  deleteSale(saleId) {
    if (!this.sales) return false;
    const initialLength = this.sales.length;
    this.sales = this.sales.filter(sale => sale.saleId !== saleId);
    if (this.sales.length < initialLength) {
      this.save();
      return true;
    }
    return false;
  }

  close() {
    clearInterval(this.autoSaveInterval);
    this.save();
  }
}

module.exports = new BotDatabase();
