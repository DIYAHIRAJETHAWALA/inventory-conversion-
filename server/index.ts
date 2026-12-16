import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { initDatabase, db } from './db.ts';
import { syncRawMaterialToTrader } from './materialHelper.ts';
import rawMaterialsRouter from './routes/rawMaterials.ts';
import recipesRouter from './routes/recipes.ts';
import purchaseOrdersRouter from './routes/purchaseOrders.ts';
import suppliersRouter from './routes/suppliers.ts';
import masterDataRouter from './routes/masterData.ts';
import reportsRouter from './routes/reports.ts';
import factoryInventoryRouter from './routes/factoryInventory.ts';
import traderRouter from './routes/trader.ts';

initDatabase();

// Sync any existing raw materials with stock > 0 into Inventory Trader
const existingMats = db.prepare('SELECT id FROM raw_materials WHERE current_stock_base > 0').all() as {
  id: number;
}[];
for (const m of existingMats) {
  syncRawMaterialToTrader(m.id);
}

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// File uploads (JPG, PNG, WebP)
const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, and WebP images are allowed.'));
    }
  },
});

app.use('/uploads', express.static(uploadsDir));

app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  res.json({ url: `/uploads/${req.file.filename}` });
});

// API Routes
app.use('/api/raw-materials', rawMaterialsRouter);
app.use('/api/recipes', recipesRouter);
app.use('/api/purchase-orders', purchaseOrdersRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/master', masterDataRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/factory-items', factoryInventoryRouter);
app.use('/api/trader', traderRouter);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Serve production build if available
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(400).json({ error: err?.message || 'Unexpected server error' });
});

app.listen(PORT, () => {
  console.log(`RestoStock ERP API running on http://localhost:${PORT}`);
});
