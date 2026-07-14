import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { Pool } from "pg";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import multer from "multer";
import nodemailer from "nodemailer";
import axios from "axios";

const PORT = process.env.PORT || 3000;
const SECRET_KEY = process.env.SECRET_KEY || "society_secret_key_123";

// Configure Multer for local memory/file buffer storage
const storage = multer.memoryStorage();
const upload = multer({ limits: { fileSize: 5 * 1024 * 1024 } }); // 5MB limit

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Connect to PostgreSQL database using environment credentials
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    connectionTimeoutMillis: 15000,
  });

  // Verify and initialize database tables
  try {
    const client = await pool.connect();
    console.log("Successfully connected to the PostgreSQL database.");
    
    // Create users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        hashed_password VARCHAR(255) NOT NULL,
        first_name VARCHAR(255) NOT NULL,
        last_name VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'resident',
        building_name VARCHAR(255),
        flat_number VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_building_flat UNIQUE (building_name, flat_number)
      );
    `);

    // Create complaints table
    await client.query(`
      CREATE TABLE IF NOT EXISTS complaints (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'General',
        priority VARCHAR(50) NOT NULL DEFAULT 'LOW',
        status VARCHAR(50) NOT NULL DEFAULT 'OPEN',
        image_url TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create notices table
    await client.query(`
      CREATE TABLE IF NOT EXISTS notices (
        id SERIAL PRIMARY KEY,
        author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        is_pinned BOOLEAN DEFAULT FALSE,
        is_important BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Seed default credentials if database is empty
    const usersCountRes = await client.query("SELECT COUNT(*) FROM users");
    const usersCount = parseInt(usersCountRes.rows[0].count);
    
    if (usersCount === 0) {
      console.log("Seeding default credentials...");
      const hashedAdminPassword = await bcrypt.hash("admin123", 10);
      const hashedResidentPassword = await bcrypt.hash("resident123", 10);

      // Seed Admin
      await client.query(`
        INSERT INTO users (email, hashed_password, first_name, last_name, role)
        VALUES ('admin@society.com', $1, 'System', 'Admin', 'admin')
      `, [hashedAdminPassword]);

      // Seed Resident
      await client.query(`
        INSERT INTO users (email, hashed_password, first_name, last_name, role, building_name, flat_number)
        VALUES ('resident@society.com', $1, 'John', 'Doe', 'resident', 'Tower A', '101')
      `, [hashedResidentPassword]);

      console.log("Default credentials seeded successfully!");
    }

    client.release();
  } catch (err: any) {
    console.error("Database initialization error:", err.message);
  }

  // Gmail SMTP Transporter lazy loader
  let gmailTransporter: nodemailer.Transporter | null = null;
  function getGmailTransporter(): nodemailer.Transporter | null {
    if (!gmailTransporter) {
      const user = process.env.GMAIL_USER;
      const pass = process.env.GMAIL_APP_PASSWORD;
      if (user && pass) {
        gmailTransporter = nodemailer.createTransport({
          service: "gmail",
          auth: { user, pass }
        });
        console.log("Gmail SMTP transporter initialized.");
      }
    }
    return gmailTransporter;
  }

  async function sendEmailNotification(to: string, subject: string, html: string) {
    const transporter = getGmailTransporter();
    if (transporter) {
      try {
        await transporter.sendMail({
          from: `"Society Maintenance Portal" <${process.env.GMAIL_USER}>`,
          to,
          subject,
          html
        });
        console.log(`Gmail sent successfully to ${to}`);
      } catch (err: any) {
        console.error(`Gmail sending failed: ${err.message}`);
      }
    } else {
      console.log(`[SMTP SIMULATOR] To: ${to}\nSubject: ${subject}\nHTML: ${html}`);
    }
  }

  // Middleware to authenticate JWT token
  async function authenticateToken(req: any, res: any, next: any) {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];
    
    if (!token) {
      return res.status(401).json({ detail: "Authentication token is missing" });
    }

    try {
      const decoded: any = jwt.verify(token, SECRET_KEY);
      const userRes = await pool.query("SELECT * FROM users WHERE id = $1", [decoded.id]);
      if (userRes.rows.length === 0) {
        return res.status(401).json({ detail: "User no longer exists" });
      }
      req.user = userRes.rows[0];
      next();
    } catch (err) {
      return res.status(401).json({ detail: "Invalid or expired token" });
    }
  }

  // Middleware to restrict access to Admins only
  function requireAdmin(req: any, res: any, next: any) {
    if (!req.user || req.user.role !== "admin") {
      return res.status(403).json({ detail: "Only administrators can perform this action" });
    }
    next();
  }

  // --- API ROUTING COMPATIBLE WITH FASTAPI PATHS ---

  // User Registration
  app.post("/api/v1/auth/register", async (req, res) => {
    const { email, password, first_name, last_name, role, building_name, flat_number, is_google } = req.body;

    if (!email || !first_name || !last_name) {
      return res.status(400).json({ detail: "Missing required registration parameters" });
    }

    if (!password && !is_google) {
      return res.status(400).json({ detail: "Password is required for non-Google accounts" });
    }

    const regEmail = email.toLowerCase().trim();
    const isAdminEmail = regEmail === "dhadiwalsanyam@gmail.com" || regEmail === "sanyamdhadiwal@gmail.com";
    const assignedRole = isAdminEmail ? "admin" : "pending";

    try {
      // Check if user already exists
      const userExists = await pool.query("SELECT id FROM users WHERE email = $1", [regEmail]);
      if (userExists.rows.length > 0) {
        return res.status(400).json({ detail: "User with this email already exists." });
      }

      // If resident and not an admin email, check unique building + flat
      if (assignedRole === "pending") {
        if (!building_name || !flat_number) {
          return res.status(400).json({ detail: "Residents must provide building name and flat number" });
        }
        const flatExists = await pool.query(
          "SELECT id FROM users WHERE building_name = $1 AND flat_number = $2",
          [building_name, flat_number]
        );
        if (flatExists.rows.length > 0) {
          return res.status(400).json({ detail: "This building and flat number is already registered by another resident." });
        }
      }

      const effectivePassword = password || `google-auto-pwd-${Math.random().toString(36).substring(2, 12)}`;
      const hashed_password = await bcrypt.hash(effectivePassword, 10);
      const insertRes = await pool.query(`
        INSERT INTO users (email, hashed_password, first_name, last_name, role, building_name, flat_number)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, email, first_name, last_name, role, building_name, flat_number, created_at
      `, [
        regEmail,
        hashed_password,
        first_name,
        last_name,
        assignedRole,
        assignedRole === "pending" ? building_name : null,
        assignedRole === "pending" ? flat_number : null
      ]);

      const user = insertRes.rows[0];

      // If registered via Google, generate access and refresh tokens to log them in automatically!
      if (is_google) {
        const access_token = jwt.sign({ id: user.id, email: user.email, role: user.role }, SECRET_KEY, { expiresIn: "7d" });
        const refresh_token = jwt.sign({ id: user.id }, SECRET_KEY, { expiresIn: "30d" });
        return res.json({
          user,
          access_token,
          refresh_token,
          is_new_google: true
        });
      }

      return res.status(211).json(user);
    } catch (err: any) {
      console.error("Register Error:", err.message);
      if (err.code === "23505") {
        return res.status(400).json({ detail: "This building and flat number combination is already registered." });
      }
      return res.status(500).json({ detail: "Failed to create user account." });
    }
  });

  // User Login (Standard OAuth2 Form support)
  app.post("/api/v1/auth/login", async (req, res) => {
    const { username, password } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({ detail: "Please provide both email (username) and password" });
    }

    try {
      const userRes = await pool.query("SELECT * FROM users WHERE email = $1", [username.toLowerCase()]);
      if (userRes.rows.length === 0) {
        return res.status(401).json({ detail: "Incorrect email or password" });
      }

      const user = userRes.rows[0];
      const valid = await bcrypt.compare(password, user.hashed_password);
      if (!valid) {
        return res.status(401).json({ detail: "Incorrect email or password" });
      }

      // Generate access and refresh tokens
      const access_token = jwt.sign({ id: user.id, email: user.email, role: user.role }, SECRET_KEY, { expiresIn: "7d" });
      const refresh_token = jwt.sign({ id: user.id }, SECRET_KEY, { expiresIn: "30d" });

      return res.json({
        access_token,
        refresh_token,
        token_type: "bearer",
        user: {
          id: user.id,
          email: user.email,
          first_name: user.first_name,
          last_name: user.last_name,
          role: user.role,
          building_name: user.building_name,
          flat_number: user.flat_number
        }
      });
    } catch (err: any) {
      console.error("Login error:", err.message);
      return res.status(500).json({ detail: "An unexpected error occurred during login." });
    }
  });

  // Fetch Current Profile
  app.get("/api/v1/auth/me", authenticateToken, (req: any, res) => {
    const u = req.user;
    return res.json({
      id: u.id,
      email: u.email,
      first_name: u.first_name,
      last_name: u.last_name,
      role: u.role,
      building_name: u.building_name,
      flat_number: u.flat_number
    });
  });

  // Google OAuth Login / Gmail Sign-In Endpoint
  app.post("/api/v1/auth/google", async (req, res) => {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ detail: "Google credential token is missing" });
    }

    try {
      // Decode or verify token via Google's API
      const googleRes = await axios.get(`https://oauth2.googleapis.com/tokeninfo?id_token=${credential}`);
      const payload = googleRes.data;

      if (!payload.email) {
        return res.status(400).json({ detail: "Unable to retrieve email from Google Account" });
      }

      const email = payload.email.toLowerCase();
      const first_name = payload.given_name || "Google";
      const last_name = payload.family_name || "User";

      // Check if user exists in db
      let userRes = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
      const isAdminEmail = email === "dhadiwalsanyam@gmail.com" || email === "sanyamdhadiwal@gmail.com";

      if (userRes.rows.length === 0 && isAdminEmail) {
        // Automatically register as Admin on the fly!
        const autoPw = `google-admin-pwd-${Math.random().toString(36).substring(2, 12)}`;
        const hp = await bcrypt.hash(autoPw, 10);
        await pool.query(`
          INSERT INTO users (email, hashed_password, first_name, last_name, role)
          VALUES ($1, $2, $3, $4, 'admin')
        `, [email, hp, first_name, last_name]);
        
        // Re-fetch
        userRes = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
      }
      
      if (userRes.rows.length > 0) {
        // Log user in
        const user = userRes.rows[0];
        const access_token = jwt.sign({ id: user.id, email: user.email, role: user.role }, SECRET_KEY, { expiresIn: "7d" });
        const refresh_token = jwt.sign({ id: user.id }, SECRET_KEY, { expiresIn: "30d" });
        
        return res.json({
          is_new: false,
          access_token,
          refresh_token,
          user: {
            id: user.id,
            email: user.email,
            first_name: user.first_name,
            last_name: user.last_name,
            role: user.role
          }
        });
      } else {
        // User does not exist, return flag to let them complete onboarding on frontend
        return res.json({
          is_new: true,
          email,
          first_name,
          last_name
        });
      }
    } catch (err: any) {
      console.error("Google Auth verification failed:", err.message);
      return res.status(400).json({ detail: "Google authentication failed. Please try again." });
    }
  });

  // COMPLAINTS PATHS

  // Fetch Complaints
  app.get("/api/v1/complaints", authenticateToken, async (req: any, res) => {
    try {
      let complaints;
      if (req.user.role === "admin") {
        complaints = await pool.query(`
          SELECT c.*, u.first_name, u.last_name, u.building_name, u.flat_number 
          FROM complaints c
          JOIN users u ON c.user_id = u.id
          ORDER BY c.created_at DESC
        `);
      } else {
        complaints = await pool.query(`
          SELECT * FROM complaints 
          WHERE user_id = $1 
          ORDER BY created_at DESC
        `, [req.user.id]);
      }
      return res.json(complaints.rows);
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to retrieve complaints." });
    }
  });

  // Raise Complaint
  app.post("/api/v1/complaints", authenticateToken, upload.single("image"), async (req: any, res) => {
    const { title, description, category, priority } = req.body;
    
    if (!title || !description) {
      return res.status(400).json({ detail: "Complaint title and description are required" });
    }

    let image_url = null;
    if (req.file) {
      // Simulate file save or use base64 dataURI
      const base64Image = req.file.buffer.toString("base64");
      image_url = `data:${req.file.mimetype};base64,${base64Image}`;
    }

    try {
      const result = await pool.query(`
        INSERT INTO complaints (user_id, title, description, category, priority, image_url)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `, [
        req.user.id,
        title,
        description,
        category || "General",
        priority || "LOW",
        image_url
      ]);

      // Trigger email alert to admin
      const adminEmail = "admin@society.com";
      sendEmailNotification(
        adminEmail,
        `New Complaint Raised: ${title}`,
        `<h3>A resident raised a new complaint</h3>
         <p><strong>Resident:</strong> ${req.user.first_name} ${req.user.last_name} (${req.user.building_name || ""}-${req.user.flat_number || ""})</p>
         <p><strong>Title:</strong> ${title}</p>
         <p><strong>Priority:</strong> ${priority || "LOW"}</p>
         <p><strong>Description:</strong> ${description}</p>`
      );

      return res.status(201).json(result.rows[0]);
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to submit complaint" });
    }
  });

  // NOTICES PATHS

  // Fetch Notices
  app.get("/api/v1/notices", authenticateToken, async (req: any, res) => {
    try {
      const result = await pool.query(`
        SELECT n.*, u.first_name, u.last_name 
        FROM notices n
        JOIN users u ON n.author_id = u.id
        ORDER BY n.is_pinned DESC, n.created_at DESC
      `);
      return res.json(result.rows);
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to load notices" });
    }
  });

  // Create Notice
  app.post("/api/v1/notices", authenticateToken, requireAdmin, async (req: any, res) => {
    const { title, content, is_pinned, is_important } = req.body;

    if (!title || !content) {
      return res.status(400).json({ detail: "Notice title and content are required" });
    }

    try {
      const result = await pool.query(`
        INSERT INTO notices (author_id, title, content, is_pinned, is_important)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `, [req.user.id, title, content, !!is_pinned, !!is_important]);

      // Broadcast email notification to residents if marked important
      if (is_important) {
        const residentsRes = await pool.query("SELECT email FROM users WHERE role = 'resident'");
        const emails = residentsRes.rows.map((row: any) => row.email);
        
        if (emails.length > 0) {
          const subject = `⚠️ IMPORTANT Notice: ${title}`;
          const htmlContent = `
            <h2>Attention Residents</h2>
            <h3>${title}</h3>
            <p>${content.replace(/\n/g, "<br>")}</p>
            <br>
            <p>Best Regards,<br>Society Management</p>
          `;
          for (const email of emails) {
            sendEmailNotification(email, subject, htmlContent);
          }
        }
      }

      return res.status(201).json(result.rows[0]);
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to publish notice" });
    }
  });

  // Update Notice
  app.put("/api/v1/notices/:id", authenticateToken, requireAdmin, async (req: any, res) => {
    const { id } = req.params;
    const { title, content, is_pinned, is_important } = req.body;

    try {
      const check = await pool.query("SELECT id FROM notices WHERE id = $1", [id]);
      if (check.rows.length === 0) {
        return res.status(404).json({ detail: "Notice not found" });
      }

      const result = await pool.query(`
        UPDATE notices 
        SET title = $1, content = $2, is_pinned = $3, is_important = $4
        WHERE id = $5
        RETURNING *
      `, [title, content, !!is_pinned, !!is_important, id]);

      return res.json(result.rows[0]);
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to update notice" });
    }
  });

  // Delete Notice
  app.delete("/api/v1/notices/:id", authenticateToken, requireAdmin, async (req: any, res) => {
    const { id } = req.params;
    try {
      const check = await pool.query("SELECT id FROM notices WHERE id = $1", [id]);
      if (check.rows.length === 0) {
        return res.status(404).json({ detail: "Notice not found" });
      }
      await pool.query("DELETE FROM notices WHERE id = $1", [id]);
      return res.json({ message: "Notice deleted successfully" });
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to delete notice" });
    }
  });

  // ADMIN DASHBOARD & MANAGEMENT

  // Admin dashboard metrics stats
  app.get("/api/v1/admin/dashboard", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const totalComplaintsRes = await pool.query("SELECT COUNT(*) FROM complaints");
      const openRes = await pool.query("SELECT COUNT(*) FROM complaints WHERE status = 'OPEN'");
      const progressRes = await pool.query("SELECT COUNT(*) FROM complaints WHERE status = 'IN_PROGRESS'");
      const resolvedRes = await pool.query("SELECT COUNT(*) FROM complaints WHERE status = 'RESOLVED'");
      const overdueRes = await pool.query("SELECT COUNT(*) FROM complaints WHERE status != 'RESOLVED' AND created_at < NOW() - INTERVAL '3 DAYS'");

      // Aggregations
      const categoryRes = await pool.query("SELECT category, COUNT(*) as count FROM complaints GROUP BY category");
      const priorityRes = await pool.query("SELECT priority, COUNT(*) as count FROM complaints GROUP BY priority");

      const complaints_by_category: any = {
        General: 0, Plumbing: 0, Electrical: 0, Security: 0, Cleanliness: 0, Parking: 0
      };
      categoryRes.rows.forEach((row: any) => {
        complaints_by_category[row.category] = parseInt(row.count);
      });

      const complaints_by_priority: any = {
        LOW: 0, MEDIUM: 0, HIGH: 0
      };
      priorityRes.rows.forEach((row: any) => {
        complaints_by_priority[row.priority.toUpperCase()] = parseInt(row.count);
      });

      return res.json({
        total_complaints: parseInt(totalComplaintsRes.rows[0].count),
        open_complaints: parseInt(openRes.rows[0].count),
        in_progress_complaints: parseInt(progressRes.rows[0].count),
        resolved_complaints: parseInt(resolvedRes.rows[0].count),
        overdue_complaints: parseInt(overdueRes.rows[0].count),
        complaints_by_category,
        complaints_by_priority
      });
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to compile dashboard metrics." });
    }
  });

  // Admin filterable complaints retrieval
  app.get("/api/v1/admin/complaints", authenticateToken, requireAdmin, async (req: any, res) => {
    const { status_filter, priority_filter } = req.query;
    try {
      let query = `
        SELECT c.*, u.first_name, u.last_name, u.building_name, u.flat_number 
        FROM complaints c
        JOIN users u ON c.user_id = u.id
      `;
      const values: any[] = [];
      const filters: string[] = [];

      if (status_filter) {
        values.push(status_filter.toUpperCase());
        filters.push(`c.status = $${values.length}`);
      }
      if (priority_filter) {
        values.push(priority_filter.toUpperCase());
        filters.push(`c.priority = $${values.length}`);
      }

      if (filters.length > 0) {
        query += " WHERE " + filters.join(" AND ");
      }

      query += " ORDER BY c.created_at DESC";

      const result = await pool.query(query, values);
      return res.json(result.rows);
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to retrieve filtered complaints." });
    }
  });

  // Update Complaint Status
  app.put("/api/v1/admin/complaints/:id/status", authenticateToken, requireAdmin, async (req: any, res) => {
    const { id } = req.params;
    const { new_status } = req.query;

    if (!new_status) {
      return res.status(400).json({ detail: "new_status query parameter is required" });
    }

    try {
      const complaintRes = await pool.query(`
        SELECT c.*, u.email, u.first_name 
        FROM complaints c
        JOIN users u ON c.user_id = u.id
        WHERE c.id = $1
      `, [id]);

      if (complaintRes.rows.length === 0) {
        return res.status(404).json({ detail: "Complaint not found" });
      }

      const complaint = complaintRes.rows[0];
      await pool.query(`
        UPDATE complaints 
        SET status = $1, updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
      `, [new_status.toUpperCase(), id]);

      // Trigger status update email
      const residentEmail = complaint.email;
      const residentName = complaint.first_name;
      const subject = `Update on Complaint #${id}: ${complaint.title}`;
      const htmlContent = `
        <h3>Dear ${residentName},</h3>
        <p>The status of your complaint <strong>"${complaint.title}"</strong> has been updated.</p>
        <p><strong>New Status:</strong> ${new_status.toUpperCase()}</p>
        <p>You can check more details by logging into the resident portal.</p>
        <br>
        <p>Best regards,<br>Society Office</p>
      `;
      sendEmailNotification(residentEmail, subject, htmlContent);

      return res.json({ message: "Status updated successfully" });
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to update complaint status" });
    }
  });

  // FETCH ALL MEMBERS
  app.get("/api/v1/admin/members", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT id, email, first_name, last_name, role, building_name, flat_number, created_at 
        FROM users 
        ORDER BY role ASC, building_name ASC, flat_number ASC
      `);
      return res.json(result.rows);
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to retrieve members." });
    }
  });

  // UPDATE MEMBER ROLE (PROMOTE/DEMOTE)
  app.put("/api/v1/admin/members/:id/role", authenticateToken, requireAdmin, async (req: any, res) => {
    const { id } = req.params;
    const { role } = req.body;


    if (role !== "admin" && role !== "resident") {
      return res.status(400).json({ detail: "Invalid role specified." });
    }

    try {
      const checkRes = await pool.query("SELECT id, first_name, email, role FROM users WHERE id = $1", [id]);
      if (checkRes.rows.length === 0) {
        return res.status(404).json({ detail: "User not found." });
      }

      const user = checkRes.rows[0];

      if (user.role === "admin" && role !== "admin") {
        const adminCountRes = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'admin'");
        const currentAdminCount = parseInt(adminCountRes.rows[0].count);
        if (currentAdminCount <= 1) {
          return res.status(400).json({ detail: "Cannot remove or demote the last remaining admin." });
        }
      }

      await pool.query("UPDATE users SET role = $1 WHERE id = $2", [role, id]);

      // Notify the user via email
      sendEmailNotification(
        user.email,
        `Society Portal: Role Updated to ${role.toUpperCase()}`,
        `<h3>Hello ${user.first_name},</h3>
         <p>An administrator has updated your access role in the Society Maintenance Tracker portal.</p>
         <p><strong>Your New Role:</strong> ${role.toUpperCase()}</p>
         <p>Please log out and log in again to experience your updated dashboard controls.</p>
         <br>
         <p>Best Regards,<br>Society Management</p>`
      );

      return res.json({ message: `Successfully updated ${user.first_name}'s role to ${role}.` });
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to update member role." });
    }
  });

  // REMOVE MEMBER BY BUILDING AND FLAT
  app.delete("/api/v1/admin/members", authenticateToken, requireAdmin, async (req: any, res) => {
    const building_name = req.query.building_name || req.body.building_name;
    const flat_number = req.query.flat_number || req.body.flat_number;

    if (!building_name || !flat_number) {
      return res.status(400).json({ detail: "Both building name and flat number are required." });
    }

    try {
      // Find user first to confirm they exist
      const checkRes = await pool.query(
        "SELECT id, first_name, last_name, email FROM users WHERE LOWER(building_name) = LOWER($1) AND LOWER(flat_number) = LOWER($2)",
        [building_name.trim(), flat_number.trim()]
      );

      if (checkRes.rows.length === 0) {
        return res.status(404).json({ detail: `No resident found at ${building_name} - Flat ${flat_number}.` });
      }

      const user = checkRes.rows[0];

      // Delete the user (ON DELETE CASCADE handles complaints and notices)
      await pool.query("DELETE FROM users WHERE id = $1", [user.id]);

      // Trigger notification email
      sendEmailNotification(
        user.email,
        "Account Removed from Society Portal",
        `<h3>Hello ${user.first_name},</h3>
         <p>Your account associated with building <strong>${building_name}</strong> and flat <strong>${flat_number}</strong> has been de-registered by the Administrator.</p>
         <p>If you believe this was an error, please contact the Society Office.</p>
         <br>
         <p>Best Regards,<br>Society Office</p>`
      );

      return res.json({ 
        message: `Successfully removed member ${user.first_name} ${user.last_name} from ${building_name} - Flat ${flat_number}.`
      });
    } catch (err: any) {
      console.error(err);
      return res.status(500).json({ detail: "Failed to remove the member." });
    }
  });

  // --- STANDARD FRONTEND HANDLING & VITE ---

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express Full-Stack Server running on port ${PORT}`);
  });
}

startServer().catch(console.error);
