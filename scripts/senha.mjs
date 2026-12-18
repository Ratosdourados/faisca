// Define a senha do acesso pela internet (VPS):
//   node scripts/senha.mjs "nova senha"
// Sem argumento: gera uma senha forte e mostra uma vez.
// Trocar a senha desconecta todos os navegadores (os agentes em 127.0.0.1 não são afetados).
import crypto from 'node:crypto';
const { setPassword } = await import('../lib/auth.js');
const pw = process.argv[2] || crypto.randomBytes(12).toString('base64url');
setPassword(pw);
console.log(process.argv[2] ? 'Senha definida. As sessões abertas foram encerradas.' : pw);
