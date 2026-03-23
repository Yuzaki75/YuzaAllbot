# Panel API Integration Guide

## Overview

The Yuzaki Discord bot now includes **Panel API integration** for Astryxnodes administrator control. This allows authorized admins to manage hosting infrastructure directly from Discord.

## Configuration

### 1. Enable Panel Integration

Edit `config.json` and update the `panelIntegration` section:

```json
"panelIntegration": {
  "enabled": true,
  "panelUrl": "https://panel.astryxnodes.com",
  "apiKey": "your_api_key_here",
  "adminRoles": ["Administrator", "Moderator"],
  "allowedAdmins": ["user_id_1", "user_id_2"]
}
```

### 2. Configuration Fields

- **enabled** (boolean): Set to `true` to enable Panel API features
- **panelUrl** (string): Your Pterodactyl/Panel base URL (e.g., `https://panel.astryxnodes.com`)
- **apiKey** (string): Your Panel API key with admin permissions
- **adminRoles** (array): Discord roles that can access panel commands
- **allowedAdmins** (array): Specific user IDs with access (empty allows all with admin roles)

### 3. Getting Your API Key

1. Log in to your Panel at `https://panel.astryxnodes.com/admin`
2. Navigate to **Account Settings** → **API Tokens**
3. Create a new API token with Admin/Application scope
4. Copy the token and paste it in the config

## Available Commands

### List All Servers
```
y!panel servers
```
Shows the first 10 servers with their:
- Server name
- Server ID
- Status (Online/Suspended)

### Get Server Details
```
y!panel server <server_id>
```
Shows detailed information:
- Server ID & Owner
- Current status
- Memory, Disk, CPU allocation

### List All Clients
```
y!panel clients
```
Displays the first 10 panel users with:
- Username
- User ID
- Email address

### Check Panel Status
```
y!panel status
```
Shows the status of all panel nodes (infrastructure):
- Node name
- Public/Private status

### View Panel Help
```
y!panel help
```
Displays all available panel commands

## Security Features

✅ **Admin-Only Access**: Only users with Administrator role or in `allowedAdmins` list can use panel commands
✅ **Permission Checks**: Every command verifies user permissions before executing
✅ **API Key Protection**: Store API key securely in config.json (never share it)
✅ **Error Handling**: API errors are caught and displayed safely to the user

## API Error Handling

The bot handles common Panel API errors:

| Error | Cause | Fix |
|-------|-------|-----|
| "Invalid response" | Panel API unreachable | Check `panelUrl` and internet connection |
| "Invalid API Key" | Wrong API token | Verify token in Panel Account Settings |
| "Server not found" | Invalid server ID | Get correct ID from `y!panel servers` |
| "Unauthorized" | API key lacks permissions | Generate new token with admin scope |

## Example Workflow

1. **Enable Panel Integration**
   ```json
   "enabled": true,
   "apiKey": "your_actual_token_here"
   ```

2. **Reload Bot Config**
   ```
   y!reload
   ```

3. **List Servers to Verify**
   ```
   y!panel servers
   ```

4. **Get Server Details**
   ```
   y!panel server c1a2b3d4
   ```

## Troubleshooting

### Panel commands not working?
- Ensure `enabled: true` in config.json
- Run `y!reload` to apply config changes
- Check that API key is correct

### Permission denied message?
- User needs Administrator role OR be in `allowedAdmins` list
- Verify Discord role assignments

### API connection failed?
- Check Panel URL is correct (should end with .com, no trailing slash)
- Verify API key is valid and hasn't expired
- Check internet connection

### Server not found?
- Use `y!panel servers` to list all servers
- Copy the exact server ID from the list
- Try `y!panel server <id>`

## API Methods Used

The bot implements the following Panel API endpoints:

- `GET /api/application/servers` - List all servers
- `GET /api/application/servers/{id}` - Get server details
- `GET /api/application/users` - List all clients
- `GET /api/application/nodes` - Get panel node status

## Advanced Features

### Adding More API Methods

To add new Panel API capabilities, extend the `PanelAPI` class in `bot.js`:

```javascript
class PanelAPI {
  async newMethod() {
    return this.request('GET', '/api/application/your-endpoint');
  }
}
```

Then add a command handler to use it.

### Custom Admin Roles

Customize which roles can access panel commands:

```json
"adminRoles": ["Owner", "Administrator", "Panel Manager"]
```

### Per-User Access Control

Allow specific users regardless of role:

```json
"allowedAdmins": ["123456789", "987654321"]
```

## Support

For issues with:
- **Panel API**: Contact Astryxnodes support
- **Discord Bot**: Check bot logs with `npm start`
- **API Key**: Regenerate in Panel Account Settings

---

**Last Updated**: 2024
**Bot Version**: Yuzaki v1.0+
**Panel Version**: Pterodactyl Panel
