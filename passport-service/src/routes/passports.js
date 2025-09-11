import { Router } from 'express';
import Passport from '../models/Passport.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { emitEvent } from '../kafka/producer.js';

const router = Router();

// Create (admin only)
router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const doc = await Passport.create({ data: req.body.data, ownerUserId: req.user.id });
    await emitEvent(process.env.KAFKA_TOPIC_CREATED, { id: doc._id.toString(), action: 'created', timestamp: Date.now(), userId: req.user.id, email: req.user.email });
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// View (admin/user)
router.get('/:id', authenticate, authorize('admin', 'user'), async (req, res) => {
  try {
    const doc = await Passport.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Not found' });
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// Update (admin only)
router.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const doc = await Passport.findByIdAndUpdate(
      req.params.id,
      { $set: { data: req.body.data } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ message: 'Not found' });
    await emitEvent(process.env.KAFKA_TOPIC_UPDATED, { id: doc._id.toString(), action: 'updated', timestamp: Date.now(), userId: req.user.id, email: req.user.email });
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// Delete (admin only)
router.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const doc = await Passport.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Not found' });
    await emitEvent(process.env.KAFKA_TOPIC_DELETED, { id: doc._id.toString(), action: 'deleted', timestamp: Date.now(), userId: req.user.id, email: req.user.email });
    return res.json({ message: 'Deleted' });
  } catch (err) {
    return res.status(500).json({ message: 'Server error', error: err.message });
  }
});

export default router;