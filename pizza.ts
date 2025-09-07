import express, { Request, Response, NextFunction } from "express";
import { pool, testConnection } from "./db";
import cors from "cors";
import dotenv from "dotenv";
import { RowDataPacket, ResultSetHeader } from "mysql2";

dotenv.config();

async function main() {
  await testConnection();

  const app = express();
  const PORT = process.env.PORT || 3000;

  app.use(cors());
  app.use(express.json());

  // Create table if not exists
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pizzas (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      size ENUM('small','medium','large') NOT NULL,
      price DECIMAL(10,2) NOT NULL,
      ingredients TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
  console.log("✅ Pizzas table ready.");

  // Middleware
  function validatePizzaId(req: Request, res: Response, next: NextFunction) {
    if (req.headers.authorization !== process.env.AUTH_TOKEN) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    next();
  }

  // Routes
  app.get("/pizzas", validatePizzaId, async (req: Request, res: Response) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>("SELECT * FROM pizzas");
      res.json(rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/pizzas/:id", validatePizzaId, async (req: Request, res: Response) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM pizzas WHERE id = ?",
        [req.params.id]
      );
      if (rows.length === 0)
        return res.status(404).json({ message: "Pizza not found" });
      res.json(rows[0]);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/pizzas", validatePizzaId, async (req: Request, res: Response) => {
    try {
      const { name, size, price, ingredients } = req.body;
      const [result] = await pool.query<ResultSetHeader>(
        "INSERT INTO pizzas (name, size, price, ingredients) VALUES (?, ?, ?, ?)",
        [name, size, price, ingredients]
      );
      res.status(201).json({ id: result.insertId, name, size, price, ingredients });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/pizzas/:id", validatePizzaId, async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      const { name, size, price, ingredients } = req.body;

      let fields: string[] = [];
      let values: any[] = [];

      if (name) { fields.push("name = ?"); values.push(name); }
      if (size) { fields.push("size = ?"); values.push(size); }
      if (price) { fields.push("price = ?"); values.push(price); }
      if (ingredients) { fields.push("ingredients = ?"); values.push(ingredients); }

      if (fields.length === 0) {
        return res.status(400).json({ message: "No fields provided for update" });
      }

      values.push(id);
      const sql = `UPDATE pizzas SET ${fields.join(", ")} WHERE id = ?`;
      const [result] = await pool.query<ResultSetHeader>(sql, values);

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: "Pizza not found" });
      }

      res.json({ message: "Pizza updated successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/pizzas/:id", validatePizzaId, async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      const [result] = await pool.query<ResultSetHeader>(
        "DELETE FROM pizzas WHERE id = ?",
        [id]
      );
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: "Pizza not found" });
      }
      res.json({ message: "Pizza deleted successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.listen(PORT, () => {
    console.log(`🍕 Pizza server running at http://localhost:${PORT}`);
  });
}

main();
