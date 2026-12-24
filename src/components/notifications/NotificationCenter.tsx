import React, { useState, useEffect, useId, useRef } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Calendar,
  Heart,
  ShieldCheck,
  MessageSquare,
  Award,
  Info,
  Clock,
  X,
} from 'lucide-react';
import { notificationService } from '../../services/notificationService';
import type { NotificationCategory, NotificationItem } from '@aashvo/contracts';
import { useApp } from '../../context/AppContext';

interface NotificationCenterProps {
  /** True while the navbar sits over a dark section: the bell turns ivory so it stays visible. */
  onDark?: boolean;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({ onDark = false }) => {
  const { currentUser, openConnectModal, setIsRentalTrustOpen } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const fetchUnreadCount = async () => {
    if (!currentUser) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await notificationService.getUnreadCount();
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // In offline mode, preserve local count
    }
  };

  const fetchNotifications = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const cat =
        selectedCategory === 'all' ? undefined : (selectedCategory as NotificationCategory);
      const res = await notificationService.getNotifications(cat, false, 25);
      setNotifications(res.items || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // Fallback notifications if offline/unreachable
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000); // 30s polling
    return () => clearInterval(interval);
  }, [currentUser]);

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen, selectedCategory]);

  // Click outside listener to dismiss
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    // Escape closes the popover and hands focus back to the bell.
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      setIsOpen(false);
      bellRef.current?.focus();
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Optimistic update
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    }
  };

  const handleNotificationClick = (item: NotificationItem) => {
    if (!item.read) {
      handleMarkAsRead(item.id, { stopPropagation: () => {} } as React.MouseEvent);
    }
    setIsOpen(false);

    // Deep-link based on category
    if (item.category === 'connect_match' || item.category === 'connect_message') {
      openConnectModal();
    } else if (
      item.category === 'agreement_update' ||
      item.category === 'inspection_update' ||
      item.category === 'property_verification'
    ) {
      setIsRentalTrustOpen(true);
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'visit_request':
      case 'visit_update':
        return <Calendar className="w-4 h-4 text-success" />;
      case 'connect_match':
      case 'connect_message':
        return <Heart className="w-4 h-4 text-danger" />;
      case 'agreement_update':
      case 'inspection_update':
        return <ShieldCheck className="w-4 h-4 text-forest-700" />;
      case 'property_verification':
        return <Award className="w-4 h-4 text-sand-700" />;
      case 'property_inquiry':
        return <MessageSquare className="w-4 h-4 text-forest-600" />;
      default:
        return <Info className="w-4 h-4 text-charcoal-500" />;
    }
  };

  const categories = [
    { id: 'all', label: 'All' },
    { id: 'visits', label: 'Visits' },
    { id: 'matches', label: 'Matches' },
    { id: 'inquiries', label: 'Inquiries' },
    { id: 'trust', label: 'Trust' },
  ];

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        type="button"
        ref={bellRef}
        onClick={() => setIsOpen(!isOpen)}
        className={`relative min-w-[44px] min-h-[44px] p-2.5 flex items-center justify-center rounded-full press-scale transition-colors duration-200 ${
          onDark ? 'hover:bg-ivory-50/10' : 'hover:bg-ivory-300/70'
        }`}
        title="Notifications"
        aria-label="Open notifications"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <Bell
          className={`w-5 h-5 transition-colors duration-200 ease-apple ${onDark ? 'text-ivory-50' : 'text-forest-800'}`}
        />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex items-center justify-center min-w-[20px] h-5 px-1 text-caption font-bold text-white bg-danger rounded-full border-2 border-canvas shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Dropdown */}
      {isOpen && (
        <div
          role="dialog"
          aria-labelledby={titleId}
          // On phones the bell is not the last control in the bar, so a panel anchored to it ran
          // off the left edge. Below sm it is pinned under the 4rem bar, 12px from both edges;
          // from sm it hangs from the bell as before. It is never taller than the screen below
          // the bar: on a short screen the list shrinks and scrolls inside it.
          className="on-light fixed inset-x-3 top-16 mt-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-96 max-h-under-bar flex flex-col bg-white rounded-2xl shadow-xl border border-charcoal-900/10 z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="pl-4 pr-2 py-2 bg-canvas/80 border-b border-charcoal-900/10 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <h2 id={titleId} className="font-serif font-bold text-base text-forest-900">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="text-caption font-semibold bg-forest-800 text-white px-2 py-0.5 rounded-full">
                  {unreadCount} unread
                </span>
              )}
            </div>
            <div className="flex items-center space-x-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="min-h-[44px] text-xs font-semibold text-forest-700 hover:text-forest-900 flex items-center space-x-1 px-2 rounded-xl hover:bg-forest-50 transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close notifications"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-charcoal-500 hover:text-charcoal-900 hover:bg-charcoal-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Category Filter Chips. shrink-0: this row scrolls sideways, so as a flex child of
              the height-capped panel it has no minimum height and would be squeezed before
              the list is. */}
          <div className="flex shrink-0 items-center space-x-1.5 px-3 py-2 bg-charcoal-50/50 border-b border-charcoal-100 overflow-x-auto text-xs">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={selectedCategory === cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[44px] px-3.5 rounded-full whitespace-nowrap transition-colors font-medium ${
                  selectedCategory === cat.id
                    ? 'bg-forest-800 text-white shadow-xs'
                    : 'bg-white text-charcoal-600 hover:bg-charcoal-100 border border-charcoal-200/60'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Notification List */}
          <div className="max-h-96 min-h-0 overflow-y-auto divide-y divide-charcoal-100">
            {loading ? (
              <div className="py-12 text-center text-xs text-charcoal-400">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <div className="w-10 h-10 rounded-full bg-forest-50 text-forest-600 mx-auto flex items-center justify-center mb-2">
                  <Bell className="w-5 h-5 opacity-60" />
                </div>
                <p className="text-sm font-semibold text-charcoal-700">All caught up!</p>
                <p className="text-xs text-charcoal-400 mt-1">
                  You have no notifications in this category.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`relative p-3.5 transition-colors flex items-start space-x-3 text-left ${
                    item.read
                      ? 'bg-white hover:bg-ivory-50/70'
                      : 'bg-forest-50/30 hover:bg-forest-50/60'
                  }`}
                >
                  {/* Category Icon */}
                  <div className="mt-0.5 p-1.5 rounded-lg bg-white border border-charcoal-200/70 shadow-xs flex-shrink-0">
                    {getCategoryIcon(item.category)}
                  </div>

                  {/* Body */}
                  <div className="flex-1 min-w-0">
                    {/* The button's ::after covers the whole row, so the row stays one click target. */}
                    <button
                      type="button"
                      onClick={() => handleNotificationClick(item)}
                      className="block w-full text-left after:absolute after:inset-0 after:content-['']"
                    >
                      <span className="flex items-center justify-between">
                        <span
                          className={`min-w-0 text-sm font-semibold truncate ${item.read ? 'text-charcoal-800' : 'text-forest-900 font-bold'}`}
                        >
                          {!item.read && <span className="sr-only">Unread: </span>}
                          {item.title}
                        </span>
                        {!item.read && (
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full bg-forest-600 ml-2 flex-shrink-0"
                          />
                        )}
                      </span>
                      <span className="text-xs text-charcoal-600 mt-0.5 line-clamp-2 leading-relaxed">
                        {item.body}
                      </span>
                    </button>
                    <div className="flex items-center justify-between mt-2 pt-1 text-caption text-charcoal-500">
                      <span className="flex items-center space-x-1">
                        <Clock className="w-3 h-3" />
                        <span>
                          {new Date(item.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </span>
                      {!item.read && (
                        <button
                          type="button"
                          onClick={(e) => handleMarkAsRead(item.id, e)}
                          className="relative z-10 -my-3 min-h-[44px] px-2 text-forest-700 hover:text-forest-900 font-medium flex items-center space-x-0.5"
                          title="Mark as read"
                        >
                          <Check className="w-3 h-3" />
                          <span>Done</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
