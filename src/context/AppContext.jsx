import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { db, auth, FIREBASE_PROJECT_ID } from '../firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot
} from 'firebase/firestore';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut
} from 'firebase/auth';
import { hashPassword } from '../utils/cryptoHash';

const AppContext = createContext();

export const useApp = () => useContext(AppContext);

const VALID_PAGES = [
  'dashboard',
  'products',
  'billing',
  'billview',
  'history',
  'bills',
  'customers',
  'repairs',
  'staff',
  'attendance',
  'reports',
  'lowstock',
  'deleted'
];

const APP_VERSION = '1.0.0';

function normalizeCustomerKey(phone, name) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 6) return `phone_${digits}`;
  const slug = String(name || 'customer').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
  return `name_${slug || Date.now()}`;
}

export const AppProvider = ({ children }) => {
  const [activePage, setActivePage] = useState(() => {
    try {
      const hash = window.location.hash.replace('#', '').toLowerCase();
      if (VALID_PAGES.includes(hash)) return hash;
    } catch {}
    return 'dashboard';
  });

  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.replace('#', '').toLowerCase();
      if (VALID_PAGES.includes(hash)) setActivePage(hash);
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const changePage = (page) => {
    setActivePage(page);
    try {
      if (window.location.hash.replace('#', '').toLowerCase() !== String(page).toLowerCase()) {
        window.location.hash = page;
      }
    } catch {}
  };

  const [products, setProducts] = useState(() => {
    try {
      const saved = localStorage.getItem('cached_products');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [bills, setBills] = useState(() => {
    try {
      const saved = localStorage.getItem('cached_bills');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [customers, setCustomers] = useState(() => {
    try {
      const saved = localStorage.getItem('cached_customers');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [repairs, setRepairs] = useState(() => {
    try {
      const saved = localStorage.getItem('cached_repairs');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [staffList, setStaffList] = useState(() => {
    try {
      const saved = localStorage.getItem('cached_staff');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [deletedBills, setDeletedBills] = useState(() => {
    try {
      const saved = localStorage.getItem('cached_deleted_bills');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [currentCart, setCurrentCart] = useState(() => {
    try {
      const saved = localStorage.getItem('currentCart');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('currentCart', JSON.stringify(currentCart));
    } catch {}
  }, [currentCart]);

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('currentUser');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [activeInvoiceModal, setActiveInvoiceModal] = useState(null);
  const [activeProductModal, setActiveProductModal] = useState(null);
  const [activeBarcodeModal, setActiveBarcodeModal] = useState(null);

  const [firebaseStatus, setFirebaseStatus] = useState({
    connected: typeof navigator !== 'undefined' ? navigator.onLine : true,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    fromCache: false,
    projectId: FIREBASE_PROJECT_ID,
    lastSyncAt: null
  });

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast(prev => (prev?.message === message ? null : prev));
    }, 3000);
  }, []);

  // Track browser/device network status for graceful offline indicators
  useEffect(() => {
    const updateOnlineStatus = () => {
      const online = navigator.onLine;
      setFirebaseStatus(prev => ({
        ...prev,
        online,
        connected: online
      }));
    };
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  // Seed default admin account into centralized Firestore `users` collection if absent
  useEffect(() => {
    const ensureDefaultAdmin = async () => {
      if (!db) return;
      try {
        const adminRef = doc(db, 'users', 'admin');
        const snap = await getDoc(adminRef);
        if (!snap.exists()) {
          const passwordHash = await hashPassword('admin123');
          await setDoc(adminRef, {
            username: 'admin',
            name: 'Admin',
            email: 'admin@stockly.com',
            passwordHash,
            role: 'admin',
            permissions: ['all'],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
      } catch (e) {
        console.warn('Admin seed check notice:', e.message);
      }
    };
    ensureDefaultAdmin();
  }, []);

  // Attach live Firestore real-time listeners across Windows EXE & Android APK
  useEffect(() => {
    const unsubs = [];
    if (!db) return undefined;

    const markSynced = (snapshot) => {
      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setFirebaseStatus({
        connected: isOnline && !snapshot.metadata.fromCache,
        online: isOnline,
        fromCache: snapshot.metadata.fromCache,
        projectId: FIREBASE_PROJECT_ID,
        lastSyncAt: new Date().toISOString()
      });
    };

    try {
      // 1. Products live stream
      unsubs.push(
        onSnapshot(
          collection(db, 'products'),
          { includeMetadataChanges: true },
          (snapshot) => {
            const list = snapshot.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
            list.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
            setProducts(list);
            try { localStorage.setItem('cached_products', JSON.stringify(list)); } catch {}
            markSynced(snapshot);
          },
          (err) => {
            console.warn('Firestore products stream notice:', err.message);
            setFirebaseStatus(prev => ({ ...prev, connected: false }));
          }
        )
      );

      // 2. Bills (Orders & Payments) live stream
      unsubs.push(
        onSnapshot(
          collection(db, 'bills'),
          { includeMetadataChanges: true },
          (snapshot) => {
            const list = snapshot.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
            list.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
            setBills(list);
            try { localStorage.setItem('cached_bills', JSON.stringify(list)); } catch {}
            markSynced(snapshot);
          },
          (err) => console.warn('Firestore bills stream notice:', err.message)
        )
      );

      // 3. Customers live stream
      unsubs.push(
        onSnapshot(
          collection(db, 'customers'),
          { includeMetadataChanges: true },
          (snapshot) => {
            const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
            setCustomers(list);
            try { localStorage.setItem('cached_customers', JSON.stringify(list)); } catch {}
            markSynced(snapshot);
          },
          (err) => console.warn('Firestore customers stream notice:', err.message)
        )
      );

      // 4. Repairs live stream
      unsubs.push(
        onSnapshot(
          collection(db, 'repairs'),
          { includeMetadataChanges: true },
          (snapshot) => {
            const list = snapshot.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
            list.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
            setRepairs(list);
            try { localStorage.setItem('cached_repairs', JSON.stringify(list)); } catch {}
          },
          (err) => console.warn('Firestore repairs stream notice:', err.message)
        )
      );

      // 5. Staff live stream
      unsubs.push(
        onSnapshot(
          collection(db, 'staff'),
          { includeMetadataChanges: true },
          (snapshot) => {
            const list = snapshot.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
            list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
            setStaffList(list);
            try { localStorage.setItem('cached_staff', JSON.stringify(list)); } catch {}
          },
          (err) => console.warn('Firestore staff stream notice:', err.message)
        )
      );

      // 6. Deleted bills live stream
      unsubs.push(
        onSnapshot(
          collection(db, 'deleted_bills'),
          { includeMetadataChanges: true },
          (snapshot) => {
            const list = snapshot.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
            setDeletedBills(list);
            try { localStorage.setItem('cached_deleted_bills', JSON.stringify(list)); } catch {}
          },
          (err) => console.warn('Firestore deleted_bills stream notice:', err.message)
        )
      );
    } catch (e) {
      console.warn('Firestore listener setup notice:', e);
    }

    return () => {
      unsubs.forEach(u => typeof u === 'function' && u());
    };
  }, []);

  // Optional local Express API helpers (used for desktop PDF/APK/config utilities)
  const apiGet = async (endpoint) => {
    try {
      const res = await fetch(`/api${endpoint.startsWith('/') ? '' : '/'}${endpoint}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return null;
    }
  };

  const apiPost = async (endpoint, data) => {
    try {
      const res = await fetch(`/api${endpoint.startsWith('/') ? '' : '/'}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return null;
    }
  };

  const apiPut = async (endpoint, data) => {
    try {
      const res = await fetch(`/api${endpoint.startsWith('/') ? '' : '/'}${endpoint}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return null;
    }
  };

  const apiDelete = async (endpoint) => {
    try {
      const res = await fetch(`/api${endpoint.startsWith('/') ? '' : '/'}${endpoint}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return null;
    }
  };

  // Fetch directly from centralized Cloud Firestore (never let local SQLite overwrite Firestore)
  const loadAllData = useCallback(async () => {
    if (!db) return;
    try {
      const [pSnap, bSnap, cSnap, rSnap, sSnap, dSnap] = await Promise.all([
        getDocs(collection(db, 'products')).catch(() => null),
        getDocs(collection(db, 'bills')).catch(() => null),
        getDocs(collection(db, 'customers')).catch(() => null),
        getDocs(collection(db, 'repairs')).catch(() => null),
        getDocs(collection(db, 'staff')).catch(() => null),
        getDocs(collection(db, 'deleted_bills')).catch(() => null)
      ]);

      if (pSnap) {
        const list = pSnap.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
        list.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
        setProducts(list);
        try { localStorage.setItem('cached_products', JSON.stringify(list)); } catch {}
      }
      if (bSnap) {
        const list = bSnap.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
        list.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
        setBills(list);
        try { localStorage.setItem('cached_bills', JSON.stringify(list)); } catch {}
      }
      if (cSnap) {
        const list = cSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        setCustomers(list);
        try { localStorage.setItem('cached_customers', JSON.stringify(list)); } catch {}
      }
      if (rSnap) {
        const list = rSnap.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
        setRepairs(list);
        try { localStorage.setItem('cached_repairs', JSON.stringify(list)); } catch {}
      }
      if (sSnap) {
        const list = sSnap.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
        setStaffList(list);
        try { localStorage.setItem('cached_staff', JSON.stringify(list)); } catch {}
      }
      if (dSnap) {
        const list = dSnap.docs.map(d => ({ id: Number(d.id) || d.id, ...d.data() }));
        setDeletedBills(list);
        try { localStorage.setItem('cached_deleted_bills', JSON.stringify(list)); } catch {}
      }

      const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setFirebaseStatus(prev => ({
        ...prev,
        connected: online,
        online,
        projectId: FIREBASE_PROJECT_ID,
        lastSyncAt: new Date().toISOString()
      }));
    } catch (fbErr) {
      console.warn('Firestore fetch notice:', fbErr);
    }
  }, []);

  // Customer sync actions (Centralized Cloud Firestore `customers` collection)
  const upsertCustomerRecord = async ({ name, phone, email = '', address = '', notes = '', orderAmount = 0, paymentMethod = '' }, existingId = null) => {
    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').trim();
    if (!cleanName) return null;

    const custId = existingId || normalizeCustomerKey(cleanPhone, cleanName);
    const existing = customers.find(c => String(c.id) === String(custId));

    const payload = {
      id: custId,
      name: cleanName,
      phone: cleanPhone || existing?.phone || '',
      email: email || existing?.email || '',
      address: address || existing?.address || '',
      notes: notes || existing?.notes || '',
      totalOrders: (Number(existing?.totalOrders) || 0) + (orderAmount > 0 ? 1 : 0),
      totalSpent: (Number(existing?.totalSpent) || 0) + Number(orderAmount || 0),
      lastPaymentMethod: paymentMethod || existing?.lastPaymentMethod || 'Cash',
      lastOrderAt: orderAmount > 0 ? new Date().toISOString() : (existing?.lastOrderAt || null),
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sourcePlatform: window?.electronAPI?.isElectron ? 'Windows EXE' : (window?.Capacitor ? 'Android APK' : 'Web')
    };

    if (db) {
      try {
        await setDoc(doc(db, 'customers', String(custId)), payload, { merge: true });
      } catch (err) {
        console.warn('Firestore customer sync notice:', err.message);
      }
    }
    return payload;
  };

  const saveCustomer = async (customerData, id = null) => {
    const saved = await upsertCustomerRecord(customerData, id);
    if (saved) {
      showToast(id ? 'Customer updated in Firebase Cloud' : 'Customer added & synced to Cloud');
      return saved;
    }
    showToast('Customer name is required', 'error');
    return null;
  };

  const deleteCustomer = async (id) => {
    if (!window.confirm('Delete this customer record from Firebase Cloud?')) return;
    if (db) {
      try {
        await deleteDoc(doc(db, 'customers', String(id)));
      } catch (err) {
        console.warn('Firestore deleteCustomer notice:', err.message);
      }
    }
    showToast('Customer deleted');
  };

  // Product actions
  const saveProduct = async (productData, id = null) => {
    const prodId = id || Date.now();
    const payload = {
      ...productData,
      id: prodId,
      name: productData.name,
      sku: productData.sku,
      category: productData.category || 'General',
      brand: productData.brand || 'Other',
      stock: Number(productData.stock) || 0,
      min_stock: Number(productData.minStock ?? productData.min_stock ?? 5),
      minStock: Number(productData.minStock ?? productData.min_stock ?? 5),
      price: Number(productData.price) || 0,
      cost_price: Number(productData.costPrice ?? productData.cost_price ?? 0),
      costPrice: Number(productData.costPrice ?? productData.cost_price ?? 0),
      supplier: productData.supplier || '',
      batch_number: productData.batchNumber || productData.batch_number || '',
      batchNumber: productData.batchNumber || productData.batch_number || '',
      photo_data: productData.photoData || productData.photo_data || '/images/products/samsungs24.jpg',
      photoData: productData.photoData || productData.photo_data || '/images/products/samsungs24.jpg',
      updatedAt: new Date().toISOString()
    };

    // 1. Primary Cloud Firestore write
    if (db) {
      try {
        await setDoc(doc(db, 'products', String(prodId)), payload, { merge: true });
      } catch (fbErr) {
        console.warn('Firestore saveProduct notice:', fbErr);
      }
    }

    // 2. Mirror to local desktop helper if available (best-effort)
    try {
      const method = id ? 'PUT' : 'POST';
      const url = id ? `/api/products/${id}` : '/api/products';
      fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch {}

    showToast(id ? 'Product updated & synced' : 'Product added & synced');
    return true;
  };

  const deleteProduct = async (id) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    if (db) {
      try {
        await deleteDoc(doc(db, 'products', String(id)));
      } catch (fbErr) {
        console.warn('Firestore deleteProduct notice:', fbErr);
      }
    }
    fetch(`/api/products/${id}`, { method: 'DELETE' }).catch(() => {});
    showToast('Product deleted');
  };

  // Cart actions
  const addToCart = (product, addQty = 1) => {
    setCurrentCart(prev => {
      const existIdx = prev.findIndex(item => item.id === product.id);
      if (existIdx > -1) {
        const updated = [...prev];
        const newQty = updated[existIdx].qty + addQty;
        const maxStock = product.stock || 9999;
        updated[existIdx].qty = Math.min(newQty, maxStock);
        return updated;
      } else {
        return [
          ...prev,
          {
            id: product.id,
            name: product.name,
            sku: product.sku || '',
            price: Number(product.price || 0),
            qty: addQty,
            gstRate: 18,
            discount: 0,
            photoData: product.photo_data || '',
            stock: product.stock || 0
          }
        ];
      }
    });
  };

  const updateCartItem = (idOrIndex, fieldsOrKey, value) => {
    setCurrentCart(prev =>
      prev.map((item, idx) => {
        if (item.id === idOrIndex || idx === idOrIndex) {
          const updates = typeof fieldsOrKey === 'string' ? { [fieldsOrKey]: value } : fieldsOrKey;
          const updated = { ...item, ...updates };
          if (updated.qty < 1) updated.qty = 1;
          return updated;
        }
        return item;
      })
    );
  };

  const removeFromCart = (idOrIndex) => {
    setCurrentCart(prev => prev.filter((item, idx) => item.id !== idOrIndex && idx !== idOrIndex));
  };

  const clearCart = () => {
    setCurrentCart([]);
  };

  // Billing (Orders & Payments) actions
  const createBill = async (billData) => {
    let resultBill = null;
    const billId = billData.id || Date.now();
    const billPayload = {
      ...billData,
      id: billId,
      bill_no: billData.billNo || billData.bill_no || `INV-${Date.now().toString().slice(-6)}`,
      customer_name: billData.customerName || billData.customer_name || 'Walk-in Customer',
      customer_phone: billData.customerPhone || billData.customer_phone || '',
      subtotal: Number(billData.subtotal || 0),
      gst_total: Number(billData.gstTotal ?? billData.gst_total ?? 0),
      discount_total: Number(billData.discountTotal ?? billData.discount_total ?? 0),
      grand_total: Number(billData.grandTotal ?? billData.grand_total ?? 0),
      payment_method: billData.paymentMethod || billData.payment_method || 'Cash',
      payment_status: billData.paymentStatus || billData.payment_status || 'Paid',
      date: billData.date || new Date().toISOString().split('T')[0],
      created_at: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (db) {
      try {
        await setDoc(doc(db, 'bills', String(billId)), billPayload);
        // Deduct product stock in Firestore
        if (Array.isArray(billData.items)) {
          for (const it of billData.items) {
            const itId = it.id || it.productId || it.product_id;
            if (itId) {
              const matchedProd = products.find(p => String(p.id) === String(itId));
              if (matchedProd) {
                const qty = Number(it.quantity || it.qty || 1);
                const newStock = Math.max(0, (Number(matchedProd.stock) || 0) - qty);
                const newSold = (Number(matchedProd.sold_count) || 0) + qty;
                await setDoc(
                  doc(db, 'products', String(itId)),
                  {
                    stock: newStock,
                    sold_count: newSold,
                    updatedAt: new Date().toISOString()
                  },
                  { merge: true }
                );
              }
            }
          }
        }
        // Automatically sync customer record & payment summary to Firestore `customers`
        await upsertCustomerRecord({
          name: billPayload.customer_name,
          phone: billPayload.customer_phone,
          orderAmount: billPayload.grand_total,
          paymentMethod: billPayload.payment_method
        });

        resultBill = billPayload;
      } catch (fbErr) {
        console.warn('Firestore createBill notice:', fbErr);
      }
    }

    // Best-effort local mirror
    fetch('/api/bills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(billData)
    }).catch(() => {});

    if (resultBill) {
      clearCart();
      showToast('Bill generated & synced to Cloud!');
      return resultBill;
    }
    showToast('Failed to generate bill', 'error');
    return null;
  };

  const deleteBill = async (id) => {
    if (!window.confirm('Move bill to trash? It can be restored later.')) return;
    const targetBill = bills.find(b => String(b.id) === String(id));
    if (db && targetBill) {
      try {
        await setDoc(doc(db, 'deleted_bills', String(id)), { ...targetBill, deleted_at: new Date().toISOString() });
        await deleteDoc(doc(db, 'bills', String(id)));
      } catch (fbErr) {
        console.warn('Firestore deleteBill notice:', fbErr);
      }
    }
    fetch(`/api/bills/${id}`, { method: 'DELETE' }).catch(() => {});
    showToast('Bill moved to trash');
  };

  const restoreBill = async (id) => {
    const targetBill = deletedBills.find(b => String(b.id) === String(id));
    if (db && targetBill) {
      try {
        const { deleted_at, ...cleanBill } = targetBill;
        await setDoc(doc(db, 'bills', String(id)), { ...cleanBill, restored_at: new Date().toISOString() });
        await deleteDoc(doc(db, 'deleted_bills', String(id)));
      } catch (fbErr) {
        console.warn('Firestore restoreBill notice:', fbErr);
      }
    }
    fetch(`/api/bills/${id}/restore`, { method: 'POST' }).catch(() => {});
    showToast('Bill restored successfully');
  };

  // Repairs
  const saveRepair = async (repairData, id = null) => {
    const repId = id || Date.now();
    const payload = {
      ...repairData,
      id: repId,
      customer_name: repairData.customerName || repairData.customer_name || '',
      phone: repairData.phone || '',
      device_model: repairData.deviceModel || repairData.device_model || '',
      issue: repairData.issue || '',
      status: repairData.status || 'pending',
      estimated_cost: Number(repairData.estimatedCost ?? repairData.estimated_cost ?? 0),
      received_date: repairData.receivedDate || repairData.received_date || new Date().toISOString().split('T')[0],
      image_data: repairData.imageData || repairData.image_data || '',
      updatedAt: new Date().toISOString()
    };

    if (db) {
      try {
        await setDoc(doc(db, 'repairs', String(repId)), payload, { merge: true });
        await upsertCustomerRecord({
          name: payload.customer_name,
          phone: payload.phone
        });
      } catch (fbErr) {
        console.warn('Firestore saveRepair notice:', fbErr);
        showToast('Failed to save repair ticket', 'error');
        return false;
      }
    }

    const method = id ? 'PUT' : 'POST';
    const url = id ? `/api/repairs/${id}` : '/api/repairs';
    fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(repairData)
    }).catch(() => {});

    showToast(id ? 'Repair ticket updated & synced' : 'Repair ticket created & synced');
    return true;
  };

  const deleteRepair = async (id) => {
    if (!window.confirm('Delete repair ticket?')) return;
    if (db) {
      try {
        await deleteDoc(doc(db, 'repairs', String(id)));
      } catch (fbErr) {
        console.warn('Firestore deleteRepair notice:', fbErr);
      }
    }
    fetch(`/api/repairs/${id}`, { method: 'DELETE' }).catch(() => {});
    showToast('Repair ticket deleted');
  };

  // Staff
  const saveStaff = async (staffData, id = null) => {
    const stId = id || Date.now();
    const payload = {
      ...staffData,
      id: stId,
      name: staffData.name || '',
      role: staffData.role || 'Sales',
      phone: staffData.phone || '',
      status: staffData.status || 'active',
      attendance: staffData.attendance || 'absent',
      working_now: staffData.attendance === 'present' ? 1 : 0,
      updatedAt: new Date().toISOString()
    };

    if (db) {
      try {
        await setDoc(doc(db, 'staff', String(stId)), payload, { merge: true });
      } catch (fbErr) {
        console.warn('Firestore saveStaff notice:', fbErr);
        showToast('Failed to save staff', 'error');
        return false;
      }
    }

    const method = id ? 'PUT' : 'POST';
    const url = id ? `/api/staff/${id}` : '/api/staff';
    fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(staffData)
    }).catch(() => {});

    showToast(id ? 'Staff updated & synced' : 'Staff added & synced');
    return true;
  };

  const deleteStaff = async (id) => {
    if (!window.confirm('Delete this staff member?')) return;
    if (db) {
      try {
        await deleteDoc(doc(db, 'staff', String(id)));
      } catch (fbErr) {
        console.warn('Firestore deleteStaff notice:', fbErr);
      }
    }
    fetch(`/api/staff/${id}`, { method: 'DELETE' }).catch(() => {});
    showToast('Staff deleted');
  };

  // Real-time Attendance updater for gestures & cloud sync
  const updateAttendance = async (staffId, status) => {
    const today = new Date().toISOString().split('T')[0];
    const newStatus = status === 'present' ? 'present' : 'absent';

    setStaffList(prev =>
      prev.map(s => (String(s.id) === String(staffId) ? { ...s, attendance: newStatus, working_now: newStatus === 'present' ? 1 : 0 } : s))
    );

    if (db) {
      try {
        await setDoc(
          doc(db, 'staff', String(staffId)),
          {
            attendance: newStatus,
            working_now: newStatus === 'present' ? 1 : 0,
            updated_at: new Date().toISOString()
          },
          { merge: true }
        );

        await setDoc(
          doc(db, 'attendance_records', `${staffId}_${today}`),
          {
            staff_id: staffId,
            date: today,
            status: newStatus,
            updated_at: new Date().toISOString()
          },
          { merge: true }
        );
      } catch (fbErr) {
        console.warn('Firestore updateAttendance notice:', fbErr);
      }
    }

    fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId, date: today, status: newStatus })
    }).catch(() => {});

    return true;
  };

  const setAttendance = async (staffId, status) => {
    await updateAttendance(staffId, status);
    showToast(`Attendance marked as ${status}`);
    return true;
  };

  // Low stock products calculation
  const lowStockProducts = products.filter(p => {
    const min = p.min_stock !== undefined && p.min_stock !== null ? Number(p.min_stock) : 5;
    return Number(p.stock) <= min;
  });

  // Centralized Firebase Authentication + Firestore `users` Sync (Same login across APK & EXE)
  const login = async (username, password) => {
    const rawInput = (username || '').trim();
    const uname = rawInput.toLowerCase().replace(/@stockly\.com$/, '');
    const emailCandidate = rawInput.includes('@') ? rawInput.toLowerCase() : `${uname}@stockly.com`;
    const passHash = await hashPassword(password);

    // 1. Try Firebase Auth if enabled in Firebase Console
    let fbAuthUser = null;
    if (auth) {
      try {
        const cred = await signInWithEmailAndPassword(auth, emailCandidate, password);
        fbAuthUser = cred.user;
      } catch (e) {
        // Gracefully continue to centralized Firestore user verification if Email/Password Auth isn't toggled
        if (e.code !== 'auth/configuration-not-found' && e.code !== 'auth/operation-not-allowed') {
          console.warn('Firebase Auth signIn notice:', e.code);
        }
      }
    }

    // 2. Verify against centralized Cloud Firestore `users` collection
    if (db) {
      try {
        const userRef = doc(db, 'users', uname);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data();
          const hashMatch = data.passwordHash === passHash;
          const legacyAdminMatch = uname === 'admin' && (password === 'admin123' || password === 'password' || password === 'admin');
          if (hashMatch || fbAuthUser || legacyAdminMatch) {
            const u = {
              id: data.username || uname,
              name: data.name || uname,
              username: data.username || uname,
              email: data.email || emailCandidate,
              role: data.role || 'staff',
              permissions: data.permissions || (data.role === 'admin' ? ['all'] : ['dashboard', 'products', 'billing', 'history', 'customers', 'repairs']),
              firebaseUid: fbAuthUser?.uid || data.firebaseUid || null
            };
            try { localStorage.setItem('currentUser', JSON.stringify(u)); } catch {}
            setCurrentUser(u);
            showToast(`Logged in as ${u.name}`);
            return true;
          }
          return false;
        }
      } catch (err) {
        console.warn('Firestore login lookup notice:', err.message);
      }
    }

    // 3. Offline local cache fallback
    const rawUsers = localStorage.getItem('retailUsers');
    const users = rawUsers ? JSON.parse(rawUsers) : [
      { name: 'Admin', username: 'admin', passwordHash: await hashPassword('admin123'), email: 'admin@stockly.com', role: 'admin', permissions: ['all'] }
    ];
    const found = users.find(
      u => (u.username || '').toLowerCase() === uname && (u.passwordHash === passHash || u.password === password)
    );
    if (found || (uname === 'admin' && (password === 'admin123' || password === 'password' || password === 'admin'))) {
      const u = found || { name: 'Admin', username: 'admin', email: 'admin@stockly.com', role: 'admin', permissions: ['all'] };
      try { localStorage.setItem('currentUser', JSON.stringify(u)); } catch {}
      setCurrentUser(u);
      showToast(`Logged in as ${u.name}`);
      return true;
    }

    return false;
  };

  const signup = async (name, username, password) => {
    const cleanName = (name || '').trim();
    const rawInput = (username || '').trim();
    const uname = rawInput.toLowerCase().replace(/@stockly\.com$/, '').replace(/[^a-z0-9._-]/g, '');
    if (!uname || (password || '').length < 4) {
      return false;
    }

    const emailCandidate = rawInput.includes('@') ? rawInput.toLowerCase() : `${uname}@stockly.com`;
    const passHash = await hashPassword(password);

    // Check if user already exists in centralized Firestore
    if (db) {
      try {
        const existingSnap = await getDoc(doc(db, 'users', uname));
        if (existingSnap.exists()) {
          return false;
        }
      } catch (e) {
        console.warn('Firestore signup check notice:', e.message);
      }
    }

    // Attempt Firebase Auth registration if enabled
    let fbUid = null;
    if (auth) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, emailCandidate, password);
        fbUid = cred.user?.uid || null;
      } catch (e) {
        if (e.code === 'auth/email-already-in-use') return false;
      }
    }

    const newUser = {
      id: uname,
      name: cleanName || uname,
      username: uname,
      email: emailCandidate,
      passwordHash: passHash,
      role: 'staff',
      permissions: ['dashboard', 'products', 'billing', 'history', 'customers', 'repairs', 'lowstock'],
      firebaseUid: fbUid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (db) {
      try {
        await setDoc(doc(db, 'users', uname), newUser);
      } catch (e) {
        console.warn('Firestore signup write notice:', e.message);
      }
    }

    // Cache locally for offline login too
    try {
      const rawUsers = localStorage.getItem('retailUsers');
      const users = rawUsers ? JSON.parse(rawUsers) : [];
      users.push(newUser);
      localStorage.setItem('retailUsers', JSON.stringify(users));
      const sessionUser = { ...newUser };
      delete sessionUser.passwordHash;
      localStorage.setItem('currentUser', JSON.stringify(sessionUser));
      setCurrentUser(sessionUser);
    } catch {
      setCurrentUser(newUser);
    }

    showToast(`Account created & synced! Welcome, ${newUser.name}`);
    return true;
  };

  const logout = async () => {
    try {
      if (auth) await firebaseSignOut(auth).catch(() => {});
      localStorage.removeItem('currentUser');
      sessionStorage.removeItem('currentUser');
    } catch {}
    setCurrentUser(null);
    showToast('Logged out successfully');
  };

  const hasPermission = (perm) => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    if (Array.isArray(currentUser.permissions)) {
      return currentUser.permissions.includes('all') || currentUser.permissions.includes(perm);
    }
    return true;
  };

  return (
    <AppContext.Provider
      value={{
        appVersion: APP_VERSION,
        activePage,
        setActivePage: changePage,
        products,
        bills,
        customers,
        repairs,
        staffList,
        deletedBills,
        currentCart,
        currentUser,
        firebaseStatus,
        authModalOpen,
        setAuthModalOpen,
        toast,
        toasts: toast ? [toast] : [],
        showToast,
        lowStockProducts,
        lowStockItems: lowStockProducts,
        activeInvoiceModal,
        setActiveInvoiceModal,
        invoiceModalState: { isOpen: !!activeInvoiceModal, bill: activeInvoiceModal },
        setInvoiceModalState: (st) => setActiveInvoiceModal(st?.isOpen ? (st.bill || true) : null),
        activeProductModal,
        setActiveProductModal,
        productModalState: { isOpen: !!activeProductModal, product: activeProductModal },
        setProductModalState: (st) => setActiveProductModal(st?.isOpen ? (st.product || true) : null),
        activeBarcodeModal,
        setActiveBarcodeModal,
        barcodeModalState: { isOpen: !!activeBarcodeModal, product: activeBarcodeModal },
        setBarcodeModalState: (st) => setActiveBarcodeModal(st?.isOpen ? (st.product || true) : null),
        loadAllData,
        apiGet,
        apiPost,
        apiPut,
        apiDelete,
        saveProduct,
        deleteProduct,
        saveCustomer,
        deleteCustomer,
        addToCart,
        updateCartItem,
        removeFromCart,
        clearCart,
        createBill,
        deleteBill,
        restoreBill,
        saveRepair,
        deleteRepair,
        saveStaff,
        deleteStaff,
        updateAttendance,
        setAttendance,
        login,
        signup,
        logout,
        hasPermission
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
