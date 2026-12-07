import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export const Counter = process.env.MONGODB_URI
  ? (mongoose.models.Counter || mongoose.model('Counter', counterSchema))
  : null;

/**
 * Generates an atomic, collision-free sequential number.
 * Seeds the counter from existingCountFn() on first run so existing records are preserved.
 */
export const getNextSequence = async (name, existingCountFn) => {
  if (!Counter) {
    const count = existingCountFn ? await existingCountFn() : 0;
    return count + 1;
  }

  const existing = await Counter.findById(name);
  if (!existing && existingCountFn) {
    const baseSeq = await existingCountFn();
    await Counter.updateOne(
      { _id: name },
      { $setOnInsert: { seq: baseSeq } },
      { upsert: true }
    );
  }

  const updated = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );

  return updated.seq;
};
