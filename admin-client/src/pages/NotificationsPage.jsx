import React, { useState, useEffect } from 'react';
import {
  Bell,
  Send,
  Sparkles,
  Package,
  Megaphone,
  RefreshCw,
  CheckCircle2,
  Smartphone,
  Users,
  Clock,
  Image as ImageIcon,
} from 'lucide-react';
import { notificationsAPI, uploadAPI } from '../services/api';
import { useToast } from '../context/ToastContext';

const QUICK_TEMPLATES = [
  {
    label: 'New Stock Arrived',
    title: '🔥 Fresh Stock Arrived!',
    body: 'New Jaquar, Astral & Cera wholesale stock has arrived at Morbi central warehouse. Open Catalog to book orders now!',
  },
  {
    label: 'Special Wholesale Offer',
    title: '🎉 Special Wholesale Scheme!',
    body: 'Limited-time extra margin on master box orders this week. Check updated prices in your app.',
  },
  {
    label: 'Dispatch / Holiday Notice',
    title: '🚚 Important Dispatch Update',
    body: 'Please punch your urgent orders before 4:00 PM today for same-day tempo dispatch.',
  },
  {
    label: 'Ledger & Payment Reminder',
    title: '💰 Friendly Payment Reminder',
    body: 'Please check your pending GST / Rough ledger balance in the app and keep payment ready for our salesman visit.',
  },
];

export const NotificationsPage = () => {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await notificationsAPI.getAll({ limit: 50 });
      if (res.data.success) {
        setHistory(res.data.notifications || []);
      }
    } catch (err) {
      console.error('Error loading notification history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await uploadAPI.uploadPhoto(fd);
      if (res.data.success) {
        setImageUrl(res.data.fullUrl || res.data.imageUrl);
        toast.success('Banner image uploaded!', 'Image Ready');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload image', 'Upload Error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle || !cleanBody) {
      toast.warning('Please enter both notification title and message.', 'Missing Fields');
      return;
    }

    setSending(true);
    try {
      const res = await notificationsAPI.sendCustom({
        title: cleanTitle,
        body: cleanBody,
        imageUrl: imageUrl.trim(),
      });
      if (res.data.success) {
        const n = res.data.notification;
        toast.success(
          `Broadcast sent to ${n?.recipientCount || 0} shop owner(s) (${n?.pushDeliveredCount || 0} push devices)!`,
          'Notification Sent'
        );
        setTitle('');
        setBody('');
        setImageUrl('');
        fetchHistory();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send notification', 'Broadcast Failed');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-sky-400" />
            <h1 className="text-xl font-bold text-white tracking-tight">
              Shop Owner Push Notifications & Broadcasts
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Shop owners are automatically notified whenever a new product is added. Use this panel to send custom announcements to all Shop Owners at once.
          </p>
        </div>

        <button
          onClick={fetchHistory}
          className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors self-start sm:self-auto"
          title="Refresh broadcast log"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Composer + Live Mobile Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSend}
          className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-sky-400" />
              <span>Send Custom Notification to All Shop Owners</span>
            </h2>
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              All Active Retailers
            </span>
          </div>

          {/* Quick Templates */}
          <div>
            <div className="text-[11px] font-semibold text-slate-400 mb-2 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Quick Templates:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setTitle(tpl.title);
                    setBody(tpl.body);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Notification Title *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              placeholder="e.g. 🔥 New Jaquar Series Stock Arrived!"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Message Body */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Message Body *
              </label>
              <span className="text-[10px] text-slate-500">{body.length}/300</span>
            </div>
            <textarea
              rows={3}
              required
              maxLength={300}
              placeholder="Write the message every shop owner will receive on their phone..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Optional Image */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Optional Image URL (shown inside app inbox)
              </label>
              <input
                type="text"
                placeholder="https://... or upload an image"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-500"
              />
            </div>
            <label className="cursor-pointer py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors">
              <ImageIcon className="w-4 h-4 text-sky-400" />
              <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                disabled={uploadingImage}
              />
            </label>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={sending || uploadingImage}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-sky-950/50 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? 'Sending Broadcast...' : 'Send Notification to All Shop Owners'}</span>
            </button>
          </div>
        </form>

        {/* Live Phone Preview */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="text-xs font-bold text-slate-300 mb-4 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-indigo-400" />
              <span>Shop Owner Phone Preview</span>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5 shadow-inner">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <div className="flex items-center gap-1.5 font-bold text-sky-400">
                  <Bell className="w-3.5 h-3.5" />
                  <span>SHIVAM MARKETING</span>
                </div>
                <span>now</span>
              </div>
              <div className="text-xs font-bold text-white break-words">
                {title.trim() || 'Notification Title Preview'}
              </div>
              <div className="text-[11px] text-slate-300 leading-relaxed break-words">
                {body.trim() || 'Your announcement message will appear here on all shop owners’ phones and in their app inbox.'}
              </div>
              {imageUrl && (
                <img
                  src={imageUrl}
                  alt="Notification attachment"
                  className="w-full h-28 object-cover rounded-xl border border-slate-800 mt-2"
                />
              )}
            </div>
          </div>

          <div className="mt-4 p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-[11px] text-sky-200 leading-relaxed">
            Every alert is delivered via <b>Expo Push</b> (to registered Android devices), <b>Live Socket</b> (when app is open), and saved in the Shop Owner <b>Notification Bell Inbox</b>.
          </div>
        </div>
      </div>

      {/* Broadcast History */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <h2 className="font-bold text-white text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-400" />
            <span>Notification Broadcast Log ({history.length})</span>
          </h2>
        </div>

        <div className="divide-y divide-slate-800">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading broadcast log...</div>
          ) : history.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No notifications sent yet. Add a new product or send a custom broadcast above.
            </div>
          ) : (
            history.map((n) => (
              <div key={n._id} className="p-4 hover:bg-slate-800/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      n.type === 'NEW_PRODUCT'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                    }`}
                  >
                    {n.type === 'NEW_PRODUCT' ? <Package className="w-4 h-4" /> : <Megaphone className="w-4 h-4" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white">{n.title}</span>
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                          n.type === 'NEW_PRODUCT'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                        }`}
                      >
                        {n.type === 'NEW_PRODUCT' ? 'AUTO: NEW PRODUCT' : 'CUSTOM BROADCAST'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{n.body}</p>
                    <div className="text-[10px] text-slate-500 mt-1 flex items-center gap-3 flex-wrap">
                      <span>
                        {new Date(n.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {n.sentBy?.name && <span>By: {n.sentBy.name}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 text-[11px]">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-sky-400" />
                    <span>{n.recipientCount || 0} Shops</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{n.pushDeliveredCount || 0}/{n.pushAttemptedCount || 0} Push</span>
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
