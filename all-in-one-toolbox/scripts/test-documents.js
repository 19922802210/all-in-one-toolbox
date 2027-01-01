// Run document round-trip tests; prerequisites are documented in docs/chat-attachments.md.
const { spawnSync } = require('child_process');
const command = process.platform === 'win32' ? 'python' : 'python3';
const result = spawnSync(command, ['-m', 'unittest', 'discover', '-s', 'test/document', '-v'], { stdio: 'inherit' });
if (result.error) console.error('Document tests require Python and dependencies: ' + result.error.message);
process.exit(result.status === 0 ? 0 : 1);
