import { Router } from 'express';
import { db } from '../db.ts';

const router = Router();

router.get('/', (_req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM suppliers ORDER BY id DESC').all();
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', (req, res) => {
  try {
    const { name, contact_person, phone, email, address, gst_number, status } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Supplier name is required.' });
    }
    const r = db
      .prepare(
        'INSERT INTO suppliers (name, contact_person, phone, email, address, gst_number, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        String(name).trim(),
        String(contact_person || ''),
        String(phone || ''),
        String(email || ''),
        String(address || ''),
        String(gst_number || ''),
        status === 'Inactive' ? 'Inactive' : 'Active'
      );
    res.status(201).json(db.prepare('SELECT * FROM suppliers WHERE id = ?').get(Number(r.lastInsertRowid)));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, contact_person, phone, email, address, gst_number, status } = req.body;
    db.prepare(
      'UPDATE suppliers SET name = ?, contact_person = ?, phone = ?, email = ?, address = ?, gst_number = ?, status = ? WHERE id = ?'
    ).run(
      String(name || '').trim(),
      String(contact_person || ''),
      String(phone || ''),
      String(email || ''),
      String(address || ''),
      String(gst_number || ''),
      status === 'Inactive' ? 'Inactive' : 'Active',
      id
    );
    res.json(db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
