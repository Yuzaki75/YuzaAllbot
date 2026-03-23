# 🎫 Ticket Import Guide

## Overview
This guide shows how to migrate tickets from your old ticket bot to the new bot, including recreating channels.

## Two-Step Import Process

### Step 1️⃣: Import Ticket Data
```
y!ticket import [attach JSON file]
```
or
```
y!ticket import [JSON string]
```

### Step 2️⃣: Recreate Channels (Optional But Recommended)
```
y!ticket importchannels
```

This recreates Discord channels for tickets that have channel data in the import JSON.

## Usage Methods

### Method 1: Upload JSON File (Easiest)
```
y!ticket import [attach JSON file]
```

1. Export your old tickets as JSON
2. Include optional `channelData` field
3. Run the command and attach the JSON file
4. Bot imports tickets and gives you the option to import channels
5. Run `y!ticket importchannels` to recreate channels

### Method 2: Paste JSON String
```
y!ticket import [JSON data here]
```

Example:
```
y!ticket import [{"number":1,"userId":"123456789","reason":"Bug report","status":"open"}]
```

### Method 3: Import Channels After Tickets
If your tickets are already imported:
```
y!ticket importchannels
```

This will:
- ✅ Automatically detect imported tickets with channel data
- ✅ Create Discord channels with original names
- ✅ Set channel topics and permissions
- ✅ Link channels back to tickets
- ✅ Place them in a "Tickets" category

## JSON Format

### Full Example with Channel Data
```json
[
  {
    "id": "OLD_TICKET_001",
    "number": 1,
    "userId": "123456789012345678",
    "reason": "Website is down",
    "status": "open",
    "channelId": "987654321098765432",
    "claimedBy": "111111111111111111",
    "locked": false,
    "createdAt": "2025-01-15T10:30:00Z",
    "closedAt": null,
    "channelData": {
      "name": "ticket-1",
      "topic": "Website is down",
      "permissions": [
        {
          "id": "GUILD_ID",
          "deny": ["ViewChannel"]
        },
        {
          "id": "123456789012345678",
          "allow": ["ViewChannel", "SendMessages", "ReadMessageHistory"]
        },
        {
          "id": "SUPPORT_ROLE_ID",
          "allow": ["ViewChannel", "SendMessages", "ReadMessageHistory"]
        }
      ]
    }
  }
]
```

### Minimal Example (Tickets Only, No Channels)
```json
[
  {
    "userId": "123456789",
    "reason": "Support needed"
  }
]
```

### With Channel Data Only
```json
[
  {
    "userId": "123456789",
    "reason": "Bug report",
    "channelData": {
      "name": "ticket-1",
      "topic": "Bug: Login broken"
    }
  }
]
```

## Supported Field Names

The bot will auto-map these field names from your old bot format:

| Old Field Names | Purpose |
|---|---|
| `userId`, `user_id`, `author`, `creator` | User who created the ticket |
| `reason`, `subject`, `title`, `description` | Ticket reason/subject |
| `status`, `state` | Ticket status (open/closed) |
| `channelId`, `channel_id` | Discord channel ID (optional) |
| `claimedBy`, `claimed_by`, `assignee` | Who claimed the ticket |
| `locked`, `is_locked` | Is ticket locked? |
| `createdAt`, `created_at`, `createdTimestamp` | Creation date |
| `closedAt`, `closed_at`, `closedTimestamp` | Closing date |
| `number`, `ticketNumber`, `id` | Ticket number (auto-assigned if missing) |
| `channelData`, `channel` | **Channel metadata for recreation** |

## Channel Data Structure

### channelData Properties

```javascript
{
  "channelData": {
    "name": "ticket-1",              // Channel name (optional, default: ticket-NUMBER)
    "topic": "Bug report",            // Channel topic (optional)
    "permissions": [                  // Permission overwrites (optional)
      {
        "id": "ROLE_OR_USER_ID",
        "allow": ["ViewChannel", "SendMessages"],
        "deny": []
      }
    ]
  }
}
```

### Auto-Generated Channels
If `channelData` is missing, channels will be auto-created with:
- **Name**: `ticket-{number}`
- **Topic**: Based on ticket reason
- **Permissions**: Hide from @everyone, allow ticket creator + support staff

## Data Type Support

- **Timestamps**: ISO 8601 strings (`2025-01-15T10:30:00Z`) or milliseconds (epoch)
- **User IDs**: Discord user IDs as strings
- **Channel IDs**: Discord channel IDs as strings
- **Status**: "open", "closed", or any status value
- **Booleans**: `true`, `false`, `0`, `1`

## Import Reports

### Ticket Import Report
```
✅ Imported: 42 tickets
❌ Failed: 2 tickets  
📈 New Ticket Counter: 127
```

### Channel Import Report
```
✅ Created: 35 channels
❌ Failed: 7 channels
📋 Total: 42 tickets

Errors (showing first 5):
Ticket #5: Missing permissions data
...
```

### If Errors Occur

The bot shows up to 5 errors. Common issues:
- **Missing userId**: Each ticket needs a user ID
- **Invalid JSON**: Check your JSON syntax
- **Database error**: Contact server owner
- **Permission denied**: Bot can't create channels (missing permissions)
- **Category full**: Discord channels category is full

## Examples

### Example 1: Simple Tickets with Auto Channels
```json
[
  {
    "userId": "123456789",
    "reason": "Bug: Login not working"
  },
  {
    "userId": "987654321",
    "reason": "Feature: Dark mode"
  }
]
```

### Example 2: Tickets with Custom Channel Names
```json
[
  {
    "userId": "123456789",
    "reason": "Payment issue",
    "channelData": {
      "name": "urgent-payment-123",
      "topic": "Payment processing error"
    }
  }
]
```

### Example 3: Tickets with Full Channel Permissions
```json
[
  {
    "userId": "123456789",
    "reason": "VIP support request",
    "channelData": {
      "name": "vip-ticket-1",
      "permissions": [
        {
          "id": "GUILD_ID",
          "deny": ["ViewChannel"]
        },
        {
          "id": "123456789",
          "allow": ["ViewChannel", "SendMessages"]
        },
        {
          "id": "VIP_ROLE_ID",
          "allow": ["ViewChannel", "SendMessages", "ManageChannels"]
        }
      ]
    }
  }
]
```

### Example 4: From Popular Ticket Bots

**Ticket Tool Bot Format:**
```json
[
  {
    "id": "ticket_123",
    "user_id": "456789",
    "title": "Issue report",
    "state": "open",
    "channel": {
      "name": "ticket-issue-1",
      "topic": "Issue report"
    }
  }
]
```

**UnbelievaBoat Tickets:**
```json
[
  {
    "ticket_id": "456",
    "author": "789012",
    "subject": "Support request",
    "status": "open"
  }
]
```

## Import Workflow

1. **Export** tickets from old bot → JSON file
2. **Add** `channelData` (optional) to each ticket if you want to recreate channels
3. **Upload** JSON file: `y!ticket import [file.json]`
4. **Wait** for import to complete
5. **Recreate** channels: `y!ticket importchannels`
6. **Verify** channels and tickets are linked

## Best Practices

✅ **Do:**
- Export tickets as JSON from your old bot
- Test with a small batch first
- Keep user IDs as strings
- Use ISO 8601 for dates
- Include channel data for important tickets
- Verify permissions after import
- Run `y!ticket importchannels` after importing tickets

❌ **Don't:**
- Remove required fields
- Mix different field name formats in one file
- Include null values for required fields
- Use special characters without escaping in channel names
- Delete old channels until import is confirmed
- Forget to run `importchannels` if you want channels restored

## Need Help?

If import fails:
1. Check the error message
2. Validate your JSON at [jsonlint.com](https://jsonlint.com)
3. Ensure all required fields are present
4. Try importing one ticket at a time to identify issues
5. Make sure bot has permission to create channels

## After Import

✅ Old tickets are now in the new system
✅ Tickets retain their number, status, and dates
✅ Channels are recreated with original settings
✅ All data is backed up to SQLite database
✅ You can close/manage imported tickets normally
✅ Support staff automatically added to channels
✅ Tickets synced to new channel IDs

---

**Sample Import File**: See `sample_tickets_to_import.json` for examples  
**Commands**:
- `y!ticket import` - Import tickets from JSON
- `y!ticket importchannels` - Recreate channels for imported tickets
- `y!ticket list` - View your tickets
- `y!ticket close <id>` - Close a ticket

**Need to bulk export from old bot?** Ask your bot owner for database access or export feature.
