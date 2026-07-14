const fs = require('fs');

let content = fs.readFileSync('server.ts', 'utf8');

const targetStr = `    try {
      const checkRes = await pool.query("SELECT id, first_name, email FROM users WHERE id = $1", [id]);
      if (checkRes.rows.length === 0) {
        return res.status(404).json({ detail: "User not found." });
      }

      const user = checkRes.rows[0];

      await pool.query("UPDATE users SET role = $1 WHERE id = $2", [role, id]);`;

const replacementStr = `    try {
      const checkRes = await pool.query("SELECT id, first_name, email, role FROM users WHERE id = $1", [id]);
      if (checkRes.rows.length === 0) {
        return res.status(404).json({ detail: "User not found." });
      }

      const user = checkRes.rows[0];

      // Ensure there is at least 1 admin
      if (user.role === "admin" && role !== "admin") {
        const adminCountRes = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'admin'");
        const currentAdminCount = parseInt(adminCountRes.rows[0].count);
        if (currentAdminCount <= 1) {
          return res.status(400).json({ detail: "Cannot remove or demote the last remaining admin." });
        }
      }

      await pool.query("UPDATE users SET role = $1 WHERE id = $2", [role, id]);`;

if (content.includes(targetStr)) {
  content = content.replace(targetStr, replacementStr);
  fs.writeFileSync('server.ts', content);
  console.log('Patched server.ts successfully');
} else {
  console.log('Target string not found!');
}
