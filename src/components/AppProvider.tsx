"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import type { CartItem, OrderStatus, Product } from "@/types";
import { formatCurrency } from "@/lib/format";
import {
  registerWebFcmToken,
  subscribeForegroundFcmMessages,
} from "@/lib/notifications/fcm-client";
import {
  playOrderReceivedSound,
  primeOrderReceivedSound,
} from "@/lib/notifications/order-sound";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: "info" | "success" | "warning" | "error";
  undoLabel?: string;
  onUndo?: () => void;
}

export interface ActivityItem {
  id: string;
  title: string;
  message: string;
  orderId?: string;
  timestamp: string;
  read: boolean;
}

type AlertPermission = NotificationPermission | "unsupported";

function playInteractionFeedback(sound: boolean, haptics: boolean) {
  if (typeof window === "undefined") return;
  if (haptics && typeof navigator.vibrate === "function") {
    navigator.vibrate(12);
  }
  if (!sound || typeof window.AudioContext === "undefined") return;

  const context = new window.AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(660, context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(
    880,
    context.currentTime + 0.06
  );
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.035, context.currentTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.09);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.onended = () => {
    void context.close();
  };
  oscillator.start();
  oscillator.stop(context.currentTime + 0.1);
}

interface AppContextValue {
  theme: "light" | "dark";
  toggleTheme: () => void;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (product: Product, quantity?: number) => void;
  updateCartQty: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  wishlist: string[];
  toggleWishlist: (product: Product) => void;
  isWishlistOpen: boolean;
  setWishlistOpen: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  webPermission: AlertPermission;
  requestWebPermission: (userEmail?: string) => Promise<AlertPermission>;
  syncFcmDeviceToken: (userEmail?: string) => Promise<string | null>;
  notifyOrderConfirmed: (
    orderId: string,
    total: number
  ) => "sent" | "denied" | "unsupported" | "pending";
  notifyOrderStatusUpdate: (orderId: string, status: OrderStatus) => void;
  toasts: ToastItem[];
  pushToast: (
    toast: Omit<ToastItem, "id">,
    options?: { feedback?: boolean }
  ) => void;
  dismissToast: (id: string) => void;
  activities: ActivityItem[];
  unreadCount: number;
  markAllActivitiesRead: () => void;
  addActivity: (item: Omit<ActivityItem, "id" | "timestamp" | "read">) => void;
  isOnline: boolean;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  hapticsEnabled: boolean;
  setHapticsEnabled: (enabled: boolean) => void;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  confirmed: "confirmed and queued for dispatch",
  processing: "being packed and inspected",
  shipped: "on its way",
  delivered: "delivered",
  cancelled: "cancelled and restocked",
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const recentLocalAlertRef = useRef<Map<string, number>>(new Map());

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [isCartOpen, setCartOpen] = useState(false);
  const [isWishlistOpen, setWishlistOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [webPermission, setWebPermission] = useState<AlertPermission>("default");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([
    {
      id: "act-welcome",
      title: "Welcome to Knurl",
      message: "Press / to search gear, or G then O to view your orders.",
      timestamp: new Date().toISOString(),
      read: false,
    },
  ]);
  const [isOnline, setIsOnline] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const updateSoundEnabled = useCallback((enabled: boolean) => {
    if (enabled) {
      primeOrderReceivedSound();
      playOrderReceivedSound(true);
    }
    setSoundEnabled(enabled);
  }, []);

  // Hydrate persisted state and register service worker for background order alerts
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("knurl_theme");
      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
      } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        setTheme("dark");
      }
      const savedCart = localStorage.getItem("knurl_cart");
      if (savedCart) setCart(JSON.parse(savedCart));
      const savedWish = localStorage.getItem("knurl_wishlist");
      if (savedWish) setWishlist(JSON.parse(savedWish));
      const savedSound = localStorage.getItem("knurl_sound");
      const savedHaptics = localStorage.getItem("knurl_haptics");
      setSoundEnabled(savedSound !== "false");
      setHapticsEnabled(savedHaptics !== "false");
    } catch {
      // Ignore storage access errors
    }

    if (typeof window !== "undefined") {
      setIsOnline(navigator.onLine);
      if ("Notification" in window) {
        setWebPermission(Notification.permission);
      } else {
        setWebPermission("unsupported");
      }
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .register("/sw.js")
          .then((reg) => {
            swRegRef.current = reg;
            if ("Notification" in window && Notification.permission === "granted") {
              fetch("/api/auth/session", { cache: "no-store" })
                .then(async (response) => {
                  if (!response.ok) return;
                  const data = (await response.json()) as {
                    user: { email: string } | null;
                  };
                  if (data.user) {
                    void registerWebFcmToken({
                      serviceWorkerRegistration: reg,
                      userEmail: data.user.email,
                    });
                  }
                })
                .catch(() => {});
            }
          })
          .catch(() => {
            // Gracefully fall back to window.Notification
          });
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    const syncPermission = () => {
      if (document.visibilityState !== "visible") return;
      setWebPermission(
        "Notification" in window ? Notification.permission : "unsupported"
      );
    };

    window.addEventListener("focus", syncPermission);
    document.addEventListener("visibilitychange", syncPermission);
    return () => {
      window.removeEventListener("focus", syncPermission);
      document.removeEventListener("visibilitychange", syncPermission);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("knurl_theme", theme);
    } catch {}
  }, [theme, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("knurl_cart", JSON.stringify(cart));
    } catch {}
  }, [cart, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("knurl_wishlist", JSON.stringify(wishlist));
    } catch {}
  }, [wishlist, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("knurl_sound", String(soundEnabled));
      localStorage.setItem("knurl_haptics", String(hapticsEnabled));
    } catch {}
  }, [soundEnabled, hapticsEnabled, hydrated]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      toast: Omit<ToastItem, "id">,
      options?: { feedback?: boolean }
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
      window.setTimeout(() => dismissToast(id), toast.onUndo ? 5500 : 3800);
      if (options?.feedback !== false) {
        playInteractionFeedback(soundEnabled, hapticsEnabled);
      }
    },
    [dismissToast, soundEnabled, hapticsEnabled]
  );

  const addActivity = useCallback(
    (item: Omit<ActivityItem, "id" | "timestamp" | "read">) => {
      setActivities((prev) =>
        [
          {
            ...item,
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: new Date().toISOString(),
            read: false,
          },
          ...prev,
        ].slice(0, 20)
      );
    },
    []
  );

  const markAllActivitiesRead = useCallback(() => {
    setActivities((prev) => prev.map((a) => ({ ...a, read: true })));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const addToCart = useCallback(
    (product: Product, quantity = 1) => {
      if (product.stock <= 0) {
        pushToast({
          title: "Out of stock",
          description: `${product.name} is currently unavailable.`,
          variant: "warning",
        });
        return;
      }
      setCart((prev) => {
        const existing = prev.find((i) => i.productId === product.id);
        if (existing) {
          const nextQty = Math.min(product.stock, existing.quantity + quantity);
          return prev.map((i) =>
            i.productId === product.id ? { ...i, quantity: nextQty } : i
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            sku: product.sku,
            name: product.name,
            price: product.price,
            quantity: Math.min(product.stock, quantity),
            imageUrl: product.imageUrl,
            category: product.category,
            stock: product.stock,
          },
        ];
      });
      pushToast({
        title: "Added to cart",
        description: product.name,
        variant: "success",
      });
    },
    [pushToast]
  );

  const updateCartQty = useCallback((productId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.productId === productId
          ? { ...i, quantity: Math.min(i.stock, quantity) }
          : i
      )
    );
  }, []);

  const removeFromCart = useCallback(
    (productId: string) => {
      let removed: CartItem | undefined;
      setCart((prev) => {
        removed = prev.find((i) => i.productId === productId);
        return prev.filter((i) => i.productId !== productId);
      });
      if (removed) {
        const item = removed;
        pushToast({
          title: "Removed from cart",
          description: item.name,
          variant: "info",
          undoLabel: "Undo",
          onUndo: () => {
            setCart((prev) => [...prev, item]);
          },
        });
      }
    },
    [pushToast]
  );

  const clearCart = useCallback(() => setCart([]), []);

  const toggleWishlist = useCallback(
    (product: Product) => {
      setWishlist((prev) => {
        const exists = prev.includes(product.id);
        const next = exists
          ? prev.filter((id) => id !== product.id)
          : [...prev, product.id];
        pushToast({
          title: exists ? "Removed from wishlist" : "Saved to wishlist",
          description: product.name,
          variant: "info",
          undoLabel: "Undo",
          onUndo: () => setWishlist(prev),
        });
        return next;
      });
    },
    [pushToast]
  );

  const showNativeNotification = useCallback(
    (
      title: string,
      body: string,
      orderId: string
    ): "sent" | "denied" | "unsupported" | "pending" => {
      if (typeof window === "undefined" || !("Notification" in window)) {
        setWebPermission("unsupported");
        return "unsupported";
      }
      const permission = Notification.permission;
      setWebPermission(permission);
      if (permission === "default") {
        return "pending";
      }
      if (permission === "denied") {
        return "denied";
      }
      const url = `/orders?highlight=${encodeURIComponent(orderId)}`;
      const reg = swRegRef.current;
      const notificationOptions = {
        body,
        icon: "/icons/knurl-192.png",
        badge: "/icons/knurl-badge-72.png",
        vibrate: [160, 80, 160, 80, 260],
        silent: false,
        tag: orderId,
        renotify: true,
        data: { url, orderId },
      };
      if (reg && typeof reg.showNotification === "function") {
        reg
          .showNotification(title, notificationOptions)
          .catch(() => {
            const n = new Notification(title, {
              body,
              icon: "/icons/knurl-192.png",
              tag: orderId,
            });
            n.onclick = () => {
              window.focus();
              router.push(url);
            };
          });
        return "sent";
      }
      try {
        const n = new Notification(title, {
          body,
          icon: "/icons/knurl-192.png",
          tag: orderId,
        });
        n.onclick = () => {
          window.focus();
          router.push(url);
        };
        return "sent";
      } catch {
        return "denied";
      }
    },
    [router]
  );

  const syncFcmDeviceToken = useCallback(
    async (userEmail?: string): Promise<string | null> => {
      return registerWebFcmToken({
        serviceWorkerRegistration: swRegRef.current,
        userEmail,
      });
    },
    []
  );

  // Listen for foreground FCM messages and surface them as in-app toasts + activity items
  useEffect(() => {
    if (typeof window === "undefined" || webPermission !== "granted") return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    subscribeForegroundFcmMessages((msg) => {
      if (!active) return;
      if (msg.orderId) {
        const lastLocal = recentLocalAlertRef.current.get(msg.orderId);
        if (lastLocal && Date.now() - lastLocal < 8000) {
          return;
        }
      }
      playOrderReceivedSound(soundEnabled);
      if (hapticsEnabled && typeof navigator.vibrate === "function") {
        navigator.vibrate([160, 80, 160, 80, 260]);
      }
      addActivity({
        title: msg.title,
        message: msg.body,
        orderId: msg.orderId,
      });
      pushToast({
        title: msg.title,
        description: msg.body,
        variant: "info",
      }, { feedback: false });
    }).then((unsub) => {
      if (!active) {
        unsub();
      } else {
        unsubscribe = unsub;
      }
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [addActivity, hapticsEnabled, pushToast, soundEnabled, webPermission]);

  const requestWebPermission = useCallback(
    async (userEmail?: string): Promise<AlertPermission> => {
      if (typeof window === "undefined" || !("Notification" in window)) {
        setWebPermission("unsupported");
        return "unsupported";
      }
      try {
        const result = await Notification.requestPermission();
        setWebPermission(result);
        if (result === "granted") {
          void registerWebFcmToken({
            serviceWorkerRegistration: swRegRef.current,
            userEmail,
          });
        }
        if (result === "default") return result;
        pushToast({
          title: result === "granted" ? "Order alerts enabled" : "Order alerts blocked",
          description:
            result === "denied"
              ? "Allow notifications in your browser settings to receive live order updates."
              : undefined,
          variant: result === "granted" ? "success" : "warning",
        });
        return result;
      } catch (err) {
        pushToast({
          title: "Alerts could not be enabled",
          description:
            err instanceof Error
              ? err.message
              : "Your browser could not open the notification prompt.",
          variant: "error",
        });
        return webPermission;
      }
    },
    [pushToast, webPermission]
  );

  const notifyOrderConfirmed = useCallback(
    (
      orderId: string,
      total: number
    ): "sent" | "denied" | "unsupported" | "pending" => {
      const title = `Maison Knurl · Order Confirmed · ${orderId}`;
      const body = `Your Maison Knurl order totaling ${formatCurrency(total)} has been placed.`;
      recentLocalAlertRef.current.set(orderId, Date.now());
      playOrderReceivedSound(soundEnabled);
      if (hapticsEnabled && typeof navigator.vibrate === "function") {
        navigator.vibrate([160, 80, 160, 80, 260]);
      }
      const status = showNativeNotification(title, body, orderId);
      addActivity({ title, message: body, orderId });
      return status;
    },
    [addActivity, hapticsEnabled, showNativeNotification, soundEnabled]
  );

  const notifyOrderStatusUpdate = useCallback(
    (orderId: string, status: OrderStatus) => {
      const title = `Maison Knurl · Order ${status.charAt(0).toUpperCase() + status.slice(1)} · ${orderId}`;
      const body = `Your order is now ${STATUS_LABELS[status]}.`;
      recentLocalAlertRef.current.set(orderId, Date.now());
      playOrderReceivedSound(soundEnabled);
      if (hapticsEnabled && typeof navigator.vibrate === "function") {
        navigator.vibrate([160, 80, 160, 80, 260]);
      }
      showNativeNotification(title, body, orderId);
      addActivity({ title, message: body, orderId });
    },
    [addActivity, hapticsEnabled, showNativeNotification, soundEnabled]
  );

  // Global keyboard shortcuts: / focus search, Esc close drawers, G+O orders, G+S shop
  useEffect(() => {
    let gPressedAt = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        setCartOpen(false);
        setWishlistOpen(false);
        return;
      }

      if (isEditable) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key.toLowerCase() === "g") {
        gPressedAt = Date.now();
        return;
      }

      if (Date.now() - gPressedAt < 900) {
        if (e.key.toLowerCase() === "o") {
          e.preventDefault();
          router.push("/orders");
        } else if (e.key.toLowerCase() === "s") {
          e.preventDefault();
          router.push("/");
        }
        gPressedAt = 0;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );
  const cartSubtotal = useMemo(
    () =>
      Number(
        cart.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
      ),
    [cart]
  );
  const unreadCount = useMemo(
    () => activities.filter((a) => !a.read).length,
    [activities]
  );

  const value: AppContextValue = {
    theme,
    toggleTheme,
    cart,
    cartCount,
    cartSubtotal,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    isCartOpen,
    setCartOpen,
    wishlist,
    toggleWishlist,
    isWishlistOpen,
    setWishlistOpen,
    searchQuery,
    setSearchQuery,
    searchInputRef,
    webPermission,
    requestWebPermission,
    syncFcmDeviceToken,
    notifyOrderConfirmed,
    notifyOrderStatusUpdate,
    toasts,
    pushToast,
    dismissToast,
    activities,
    unreadCount,
    markAllActivitiesRead,
    addActivity,
    isOnline,
    soundEnabled,
    setSoundEnabled: updateSoundEnabled,
    hapticsEnabled,
    setHapticsEnabled,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
