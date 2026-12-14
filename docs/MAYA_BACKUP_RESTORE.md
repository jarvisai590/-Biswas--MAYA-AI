# MAYA local backup and restore

The Android app can export a versioned JSON backup using the native share sheet and restore it by pasting the JSON text.

## Included data

- Up to 100 recent chat messages
- Up to 200 notes
- Up to 100 user-added memories
- Character name, conversation tone, and custom instructions
- Up to 40 enabled/disabled skills, including custom Markdown instructions
- Up to 50 saved task macros (name and Agent task prompt)
- Voice enabled state and Bengali/English recognition language

## Export

Open **Memory → Backup & Restore → Export MAYA Backup**. Choose a private destination in Android's share sheet, such as a personal cloud drive or a secure file location. The share sheet exports JSON text; it does not upload the backup to MAYA's server.

## Restore

Open **Memory → Backup & Restore**, paste the full JSON backup into the text area, and choose **Validate & Restore Backup**. Review the confirmation before replacing local data.

The parser accepts only format `maya-ai-backup`, version `1`, limits input to 2 MB, bounds record counts and field lengths, and ignores malformed records. Restored notes and memories receive new local IDs.

## Cloud behavior and privacy

- Chat, Notes, and Memories restored from this backup are written to this device's local storage only.
- If signed in, Character and Skills may sync through the app's existing cloud settings effect.
- This feature does not overwrite, delete, or merge Supabase Chat, Notes, or Memories. Character and Skills may sync through the existing account settings effect. Task macros are stored locally on this device and are included in JSON backups.
- Backups may contain private conversations and notes. Store them somewhere private and do not share them publicly.

This feature does not replace a full cloud backup/restore system or import files directly from Android storage; users paste the JSON content to restore.
