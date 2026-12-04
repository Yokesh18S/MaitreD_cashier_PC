import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  PanResponder,
  BackHandler,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  LogOut,
  Plus,
  Minus,
  CheckSquare,
  Square,
  WifiOff,
  CheckCircle2,
} from 'lucide-react-native';

import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { api, refreshAuthToken, submitOrderWithOfflineFallback } from '../services/api';
import {
  getSyncCounts,
  processSyncQueue,
  subscribeSyncStatus,
  getLocalBills,
  mergeServerAndLocalOrders,
} from '../services/offlineSync';
import { peekBillNumber, allocateBillNumber, getBusinessDate } from '../services/billCounter';
import {
  buildBillThermalHtml,
  buildItemCodesHtml,
  buildHourlyReportHtml,
  buildItemWiseReportHtml,
  printThermalHtml,
} from '../services/printService';
import { dispatchWhatsAppBill } from '../services/whatsappService';
import { eventBus } from '../services/eventBus';
import { getAcSurchargeAmount, registerBranchesFromServer } from '../utils/branchUtils';
import {
  filterOrdersByDateAndAc,
  aggregateHourlySales,
  aggregateItemWiseSales,
  parseOrderDate,
  getOrderTimestamp,
  formatDateDDMMYYYY,
  extractOrdersList,
  extractOrderItems,
  mergeOrdersWithFallback,
  normalizeServerItemReport,
  normalizeServerHourlyReport,
} from '../utils/reportUtils';
import {
  findMenuItemByCode,
  addOrIncrementCartItem,
  applyAcModeToCart,
  shouldIgnoreSpacebar,
  resolveNextZone,
} from '../utils/cashierKeyboard';
import { COLORS } from '../utils/theme';

import TakeawayPhoneModal from '../components/cashier/TakeawayPhoneModal';
import FutureSaleModal from '../components/cashier/FutureSaleModal';
import InvoiceModal from '../components/cashier/InvoiceModal';
import OrderHistoryModal from '../components/cashier/OrderHistoryModal';
import AcReportModal from '../components/cashier/AcReportModal';
import DateRangeModal from '../components/cashier/DateRangeModal';

export default function CashierDashboard() {
  const { user, logout, getActiveRestaurantId, getActiveBranchInfo } = useAuth();
  const { t, fontFamily } = useLanguage();

  const restaurantId = getActiveRestaurantId();
  const branchInfo = getActiveBranchInfo();
  const acSurcharge = getAcSurchargeAmount(branchInfo);

  // Split-pane draggable cart width state
  const [cartWidth, setCartWidth] = useState(360);
  const cartWidthRef = useRef(360);
  const panStartWidthRef = useRef(360);
  const containerWidthRef = useRef(1200);
  const isResizingRef = useRef(false);
  const dragStartXRef = useRef(0);

  useEffect(() => {
    cartWidthRef.current = cartWidth;
  }, [cartWidth]);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem('cashier_cart_width');
        const num = Number(saved);
        if (Number.isFinite(num) && num >= 280 && num <= 720) {
          setCartWidth(num);
        }
      } catch (_) {}
    })();
  }, []);

  const clampCartWidth = useCallback((w) => {
    const maxW = Math.max(460, Math.floor((containerWidthRef.current || 1200) * 0.6));
    return Math.max(280, Math.min(maxW, Math.round(w)));
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onMouseMove = (e) => {
      if (!isResizingRef.current) return;
      const dx = dragStartXRef.current - e.clientX;
      setCartWidth(clampCartWidth(panStartWidthRef.current + dx));
    };
    const onMouseUp = () => {
      if (!isResizingRef.current) return;
      isResizingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      AsyncStorage.setItem('cashier_cart_width', String(cartWidthRef.current)).catch(() => {});
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [clampCartWidth]);

  const handleResizerMouseDown = useCallback((e) => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    e.preventDefault?.();
    isResizingRef.current = true;
    dragStartXRef.current = e.clientX;
    panStartWidthRef.current = cartWidthRef.current;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => Platform.OS !== 'web',
        onPanResponderGrant: () => {
          panStartWidthRef.current = cartWidthRef.current;
        },
        onPanResponderMove: (_, gestureState) => {
          setCartWidth(clampCartWidth(panStartWidthRef.current - gestureState.dx));
        },
        onPanResponderRelease: () => {
          AsyncStorage.setItem('cashier_cart_width', String(cartWidthRef.current)).catch(() => {});
        },
      }),
    [clampCartWidth]
  );

  // Core POS state
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(false);

  const [orderType, setOrderType] = useState('take-away'); // 'take-away' | 'dine-in' | 'delivery'
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [productCode, setProductCode] = useState('');
  const [searchDesc, setSearchDesc] = useState('');
  const [selectedRegion, setSelectedRegion] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const [cart, setCart] = useState([]);
  const [qtyDrafts, setQtyDrafts] = useState({});
  const [isAC, setIsAC] = useState(false);
  const [printFutureBills, setPrintFutureBills] = useState(false);
  const [extraChargesStr, setExtraChargesStr] = useState('0');
  const [futureSale, setFutureSale] = useState(null);

  // Bill counter & sync
  const [nextBillNo, setNextBillNo] = useState(1);
  const [syncCounts, setSyncCounts] = useState({ pending: 0, failed: 0 });
  const [allOrders, setAllOrders] = useState([]);

  // Modals
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [showFutureModal, setShowFutureModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [activeInvoiceBill, setActiveInvoiceBill] = useState(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showAcModal, setShowAcModal] = useState(false);
  const [showDateRangeModal, setShowDateRangeModal] = useState(false);
  const [dateRangeDefaultType, setDateRangeDefaultType] = useState('items');

  // Toast
  const [toast, setToast] = useState(null);
  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((curr) => (curr && Date.now() - curr.id >= 2800 ? null : curr));
    }, 3200);
  }, []);

  // Input refs for keyboard focus flow
  const productCodeRef = useRef(null);
  const searchDescRef = useRef(null);
  const extraChargeInputRef = useRef(null);
  const customerNameRef = useRef(null);
  const customerPhoneRef = useRef(null);
  const qtyInputRefs = useRef({});
  const orderTypeZoneRef = useRef(null);

  // Synchronized Refs to prevent stale closures in window keydown capture listener
  const cartRef = useRef(cart);
  const customerPhoneRef_val = useRef(customerPhone);
  const customerNameRef_val = useRef(customerName);
  const orderTypeRef = useRef(orderType);
  const paymentMethodRef = useRef(paymentMethod);
  const isACRef = useRef(isAC);
  const printFutureBillsRef = useRef(printFutureBills);
  const extraChargeRef_val = useRef(extraChargesStr);
  const futureSaleRef = useRef(futureSale);
  const productCodeValRef = useRef(productCode);
  const menuItemsRef = useRef(menuItems);
  const modalsOpenRef = useRef(false);

  useEffect(() => { cartRef.current = cart; }, [cart]);
  useEffect(() => { customerPhoneRef_val.current = customerPhone; }, [customerPhone]);
  useEffect(() => { customerNameRef_val.current = customerName; }, [customerName]);
  useEffect(() => { orderTypeRef.current = orderType; }, [orderType]);
  useEffect(() => { paymentMethodRef.current = paymentMethod; }, [paymentMethod]);
  useEffect(() => { isACRef.current = isAC; }, [isAC]);
  useEffect(() => { printFutureBillsRef.current = printFutureBills; }, [printFutureBills]);
  useEffect(() => { extraChargeRef_val.current = extraChargesStr; }, [extraChargesStr]);
  useEffect(() => { futureSaleRef.current = futureSale; }, [futureSale]);
  useEffect(() => { productCodeValRef.current = productCode; }, [productCode]);
  useEffect(() => { menuItemsRef.current = menuItems; }, [menuItems]);
  useEffect(() => {
    modalsOpenRef.current =
      showPhoneModal ||
      showFutureModal ||
      showInvoiceModal ||
      showHistoryModal ||
      showAcModal ||
      showDateRangeModal;
  }, [showPhoneModal, showFutureModal, showInvoiceModal, showHistoryModal, showAcModal, showDateRangeModal]);

  const focusProductCode = useCallback(() => {
    setTimeout(() => {
      productCodeRef.current?.focus?.();
    }, 30);
  }, []);

  // Load menu, categories, bill counter, sync counts
  const refreshMenuAndCategories = useCallback(async () => {
    setLoadingMenu(true);
    try {
      const [itemsRes, catRes] = await Promise.all([
        api.get('/menu/items', { params: { restaurant_id: restaurantId } }),
        api.get('/menu/categories', { params: { restaurant_id: restaurantId } }),
      ]);
      const items = Array.isArray(itemsRes.data) ? itemsRes.data : itemsRes.data?.items || [];
      const cats = Array.isArray(catRes.data) ? catRes.data : catRes.data?.categories || [];
      setMenuItems(items);
      setCategories(cats);
    } catch (_) {
    } finally {
      setLoadingMenu(false);
    }
  }, [restaurantId]);

  const refreshOrders = useCallback(async (targetDate) => {
    const dateStr = targetDate || getBusinessDate();
    let serverOrders = [];
    let totalSalesOrders = [];
    const [ordersRes, totalSalesRes] = await Promise.allSettled([
      api.get('/orders', { params: { date: dateStr, restaurant_id: restaurantId } }),
      api.get('/reports/total-sales', { params: { date: dateStr, restaurant_id: restaurantId } }),
    ]);
    if (ordersRes.status === 'fulfilled') {
      serverOrders = extractOrdersList(ordersRes.value?.data);
    }
    if (totalSalesRes.status === 'fulfilled') {
      totalSalesOrders = extractOrdersList(totalSalesRes.value?.data);
    }
    const combinedServer = mergeOrdersWithFallback(serverOrders, totalSalesOrders);
    const localOrders = await getLocalBills(restaurantId);
    const merged = mergeServerAndLocalOrders(combinedServer, localOrders);
    setAllOrders(merged);
    return merged;
  }, [restaurantId]);

  const refreshBillPreview = useCallback(async () => {
    const n = await peekBillNumber(restaurantId);
    setNextBillNo(n);
  }, [restaurantId]);

  useEffect(() => {
    setCart([]);
    setMenuItems([]);
    setCategories([]);
    setAllOrders([]);
    refreshMenuAndCategories();
    refreshOrders();
    refreshBillPreview();
    getSyncCounts().then(setSyncCounts);

    if (restaurantId) {
      api.get(`/restaurants/${restaurantId}`)
        .then((res) => {
          if (res?.data?.id) registerBranchesFromServer([res.data]);
        })
        .catch(() => {});
    }

    const unsubSync = subscribeSyncStatus(setSyncCounts);
    // 60s overnight business-date rollover check
    const dateWatch = setInterval(() => {
      refreshBillPreview();
    }, 60000);

    return () => {
      unsubSync();
      clearInterval(dateWatch);
    };
  }, [refreshMenuAndCategories, refreshOrders, refreshBillPreview]);

  // Attach Enter handler directly on Zone 0 <select> on Web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const timer = setTimeout(() => {
      const zone0 = document.querySelector('[data-zone="0"]');
      const selectEl = zone0?.querySelector('select');
      if (selectEl) {
        selectEl.setAttribute('data-zone', '0');
        const onSelectKey = (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            focusProductCode();
          }
        };
        selectEl.addEventListener('keydown', onSelectKey);
        return () => selectEl.removeEventListener('keydown', onSelectKey);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [focusProductCode]);

  // Cart manipulation helpers
  const addItemToCart = useCallback(
    (menuItem, focusQty = false) => {
      if (!menuItem) return;
      const { nextCart, targetId } = addOrIncrementCartItem(
        cartRef.current,
        menuItem,
        isACRef.current,
        acSurcharge
      );
      setCart(nextCart);
      const updated = nextCart.find((i) => String(i.id) === String(targetId));
      if (updated) {
        setQtyDrafts((prev) => ({ ...prev, [targetId]: String(updated.quantity) }));
      }
      if (focusQty) {
        setTimeout(() => {
          const el = qtyInputRefs.current[targetId];
          if (el?.focus) {
            el.focus();
            if (Platform.OS === 'web' && el.select) el.select();
          }
        }, 40);
      }
    },
    [acSurcharge]
  );

  const toggleAcMode = useCallback(() => {
    setIsAC((prev) => {
      const next = !prev;
      setCart((c) => applyAcModeToCart(c, next, acSurcharge));
      showToast(`A/C Mode ${next ? 'ON (+₹' + acSurcharge + '/item)' : 'OFF'}`, 'info');
      return next;
    });
  }, [acSurcharge, showToast]);

  const removeLastCartItem = useCallback(() => {
    setCart((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setQtyDrafts({});
    setExtraChargesStr('0');
    setFutureSale(null);
  }, []);

  const updateCartItemQty = useCallback((id, rawText) => {
    setQtyDrafts((prev) => ({ ...prev, [id]: rawText }));
    const parsed = parseFloat(rawText);
    if (!Number.isNaN(parsed) && parsed > 0) {
      setCart((prev) =>
        prev.map((item) => (String(item.id) === String(id) ? { ...item, quantity: parsed } : item))
      );
    }
  }, []);

  const stepCartItemQty = useCallback((id, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (String(item.id) !== String(id)) return item;
          const nextQ = Number((Number(item.quantity || 1) + delta).toFixed(3));
          return nextQ <= 0 ? null : { ...item, quantity: nextQ };
        })
        .filter(Boolean)
    );
  }, []);

  // Thermal reports
  const handlePrintItemCodes = useCallback(async () => {
    const html = buildItemCodesHtml(menuItemsRef.current, branchInfo);
    await printThermalHtml(html);
    focusProductCode();
  }, [branchInfo, focusProductCode]);

  const handlePrintNonAcHourly = useCallback(async () => {
    const today = getBusinessDate();
    const merged = await refreshOrders(today);
    const filtered = filterOrdersByDateAndAc(merged, { fromDate: today, toDate: today, acFilter: 'non-ac' });
    let { rows, totalRevenue } = aggregateHourlySales(filtered);

    if (rows.length === 0) {
      for (const endpoint of ['/reports/hourly', '/reports/total-sales']) {
        try {
          const res = await api.get(endpoint, {
            params: { date: today, start_date: today, end_date: today, restaurant_id: restaurantId, is_ac: false },
          });
          const srv = normalizeServerHourlyReport(res.data);
          if (srv.rows.length > 0) {
            rows = srv.rows;
            totalRevenue = srv.totalRevenue;
            break;
          }
        } catch (_) {}
      }
    }

    if (rows.length === 0) {
      showToast(`No Non-AC bills recorded for ${formatDateDDMMYYYY(new Date())}`, 'warning');
    }

    const html = buildHourlyReportHtml("Today's Non-AC Hourly Sales", rows, totalRevenue, branchInfo);
    await printThermalHtml(html);
    focusProductCode();
  }, [refreshOrders, restaurantId, branchInfo, focusProductCode, showToast]);

  const handlePrintNonAcItems = useCallback(async () => {
    const today = getBusinessDate();
    const merged = await refreshOrders(today);
    const filtered = filterOrdersByDateAndAc(merged, { fromDate: today, toDate: today, acFilter: 'non-ac' });
    let { rows, totalRevenue } = aggregateItemWiseSales(filtered);

    if (rows.length === 0) {
      for (const endpoint of ['/reports/items', '/reports/total-sales']) {
        try {
          const res = await api.get(endpoint, {
            params: { date: today, start_date: today, end_date: today, restaurant_id: restaurantId, is_ac: false },
          });
          const srv = normalizeServerItemReport(res.data);
          if (srv.rows.length > 0) {
            rows = srv.rows;
            totalRevenue = srv.totalRevenue;
            break;
          }
        } catch (_) {}
      }
    }

    if (rows.length === 0) {
      showToast(`No Non-AC items sold today (${formatDateDDMMYYYY(new Date())})`, 'warning');
    }

    const html = buildItemWiseReportHtml("Today's Non-AC Item-Wise Sales", rows, totalRevenue, branchInfo);
    await printThermalHtml(html);
    focusProductCode();
  }, [refreshOrders, restaurantId, branchInfo, focusProductCode, showToast]);

  const handlePrintDateRange = useCallback(
    async ({ reportType, acMode, fromDate, toDate }) => {
      let merged = allOrders;
      const [ordersRes, totalSalesRes] = await Promise.allSettled([
        api.get('/orders', {
          params: { start_date: fromDate, end_date: toDate, restaurant_id: restaurantId },
        }),
        api.get('/reports/total-sales', {
          params: { start_date: fromDate, end_date: toDate, restaurant_id: restaurantId },
        }),
      ]);
      const srvOrders = ordersRes.status === 'fulfilled' ? extractOrdersList(ordersRes.value?.data) : [];
      const totalSalesOrders = totalSalesRes.status === 'fulfilled' ? extractOrdersList(totalSalesRes.value?.data) : [];
      const combinedServer = mergeOrdersWithFallback(srvOrders, totalSalesOrders);
      const local = await getLocalBills(restaurantId);
      if (combinedServer.length > 0 || local.length > 0) {
        merged = mergeServerAndLocalOrders(combinedServer, local);
      }

      const filtered = filterOrdersByDateAndAc(merged, { fromDate, toDate, acFilter: acMode });
      const label = `${acMode.toUpperCase()} ${reportType === 'hourly' ? 'Hourly' : 'Item-Wise'} (${fromDate} to ${toDate})`;
      if (reportType === 'hourly') {
        let { rows, totalRevenue } = aggregateHourlySales(filtered);
        if (rows.length === 0) {
          try {
            const hRes = await api.get('/reports/hourly', {
              params: { start_date: fromDate, end_date: toDate, restaurant_id: restaurantId },
            });
            const srv = normalizeServerHourlyReport(hRes.data);
            if (srv.rows.length > 0) {
              rows = srv.rows;
              totalRevenue = srv.totalRevenue;
            }
          } catch (_) {}
        }
        await printThermalHtml(buildHourlyReportHtml(label, rows, totalRevenue, branchInfo));
      } else {
        let { rows, totalRevenue } = aggregateItemWiseSales(filtered);
        if (rows.length === 0) {
          for (const endpoint of ['/reports/items', '/reports/total-sales']) {
            try {
              const iRes = await api.get(endpoint, {
                params: { start_date: fromDate, end_date: toDate, restaurant_id: restaurantId },
              });
              const srv = normalizeServerItemReport(iRes.data);
              if (srv.rows.length > 0) {
                rows = srv.rows;
                totalRevenue = srv.totalRevenue;
                break;
              }
            } catch (_) {}
          }
        }
        await printThermalHtml(buildItemWiseReportHtml(label, rows, totalRevenue, branchInfo));
      }
      setShowDateRangeModal(false);
      focusProductCode();
    },
    [allOrders, restaurantId, branchInfo, focusProductCode]
  );

  // Checkout Execution
  const finalizeCheckout = useCallback(
    async (phoneOverride, skipWhatsApp = false) => {
      const currentCart = cartRef.current;
      if (!currentCart || currentCart.length === 0) return;

      const billNumber = await allocateBillNumber(restaurantId);
      const now = new Date();
      const businessDate = getBusinessDate(now);
      const extraCharges = Number(parseFloat(extraChargeRef_val.current || '0') || 0);
      const subtotal = currentCart.reduce(
        (s, i) => s + Number(i.price || 0) * Number(i.quantity || 1),
        0
      );
      const total = subtotal + extraCharges;
      const activeMode = orderTypeRef.current;
      const acActive = isACRef.current;
      const fSale = futureSaleRef.current;
      const finalPhone = String(phoneOverride ?? customerPhoneRef_val.current ?? '').trim();
      const finalName = String(fSale?.name || customerNameRef_val.current || '').trim();

      const modeLabel =
        activeMode === 'dine-in' ? 'Dine In' : activeMode === 'delivery' ? 'Delivery' : 'Take Away';

      const billObj = {
        billNo: billNumber,
        bill_number: billNumber,
        businessDate,
        restaurantId,
        hotel: branchInfo,
        dateStr: `${formatDateDDMMYYYY(now)} ${now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`,
        dateShort: formatDateDDMMYYYY(now),
        timeStr: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
        orderType: activeMode,
        orderModeLabel: modeLabel,
        paymentMethod: paymentMethodRef.current,
        isAC: acActive,
        customerName: finalName,
        customerPhone: finalPhone,
        deliveryAddress: fSale?.address || '',
        futureDeliveryStr: fSale?.isFutureSale
          ? `${fSale.deliveryDate} ${fSale.deliveryTime}`
          : '',
        items: currentCart,
        subtotal,
        extraCharges,
        total,
      };

      const backendOrderType =
        activeMode === 'take-away' ? 'Takeaway' : activeMode === 'delivery' ? 'Delivery' : 'Dine-in';
      const backendTableNumber = acActive
        ? `${modeLabel} (AC)`
        : activeMode === 'take-away'
        ? 'takeaway'
        : activeMode === 'delivery'
        ? 'N/A'
        : '1';
      const mappedCartItems = currentCart.map((i) => ({
        id: i.id,
        menu_item_id: i.id,
        name: i.name,
        category_name: i.category_name || i.category,
        quantity: Number(i.quantity || 1),
        price: Number(i.price || 0),
      }));

      const orderPayload = {
        restaurant_id: restaurantId,
        bill_no: billNumber,
        bill_number: billNumber,
        businessDate,
        order_type: backendOrderType,
        payment_method: paymentMethodRef.current,
        is_ac: acActive,
        table_number: backendTableNumber,
        customer_name: finalName || undefined,
        customer_phone: finalPhone || undefined,
        delivery_address: fSale?.address || undefined,
        future_delivery_at: fSale?.isFutureSale
          ? `${fSale.deliveryDate} ${fSale.deliveryTime}`
          : undefined,
        subtotal,
        gst: 0,
        service_charge: extraCharges,
        extra_charges: extraCharges,
        total_amount: total,
        cart: mappedCartItems,
        items: mappedCartItems,
        timestamp: now.toISOString(),
      };

      // 1. Silent thermal print (with Tandoori KOT split & optional F4 HOTEL COPY)
      const html = buildBillThermalHtml(billObj, {
        printHotelCopy: printFutureBillsRef.current,
      });
      await printThermalHtml(html);

      // 2. Submit to API or offline FIFO queue
      try {
        const res = await submitOrderWithOfflineFallback(orderPayload, restaurantId);
        if (res.queued) {
          showToast(`Bill #${billNumber} printed & queued offline`, 'warning');
        } else {
          showToast(`Bill #${billNumber} completed & synced`, 'success');
        }
      } catch (err) {
        showToast(`Order error: ${err?.message || 'Saved locally'}`, 'error');
      }

      // 3. WhatsApp dispatch (non-blocking)
      if (!skipWhatsApp && finalPhone.replace(/\D/g, '').length >= 10) {
        showToast(`Sending WhatsApp receipt to ${finalPhone}...`, 'info');
        dispatchWhatsAppBill(billObj).then((waRes) => {
          if (waRes?.success) {
            showToast(`WhatsApp PDF sent to ${finalPhone}`, 'success');
          } else {
            showToast(`WhatsApp skipped/failed: ${waRes?.error || 'Not configured'}`, 'warning');
          }
        });
      }

      // 4. Reset cart & refresh bill preview
      setCart([]);
      setQtyDrafts({});
      setExtraChargesStr('0');
      setCustomerName('');
      setCustomerPhone('');
      setFutureSale(null);
      setActiveInvoiceBill(billObj);
      await refreshBillPreview();
      await refreshOrders(businessDate);
      focusProductCode();
    },
    [restaurantId, branchInfo, refreshBillPreview, refreshOrders, showToast, focusProductCode]
  );

  const initiateCheckout = useCallback(() => {
    if (cartRef.current.length === 0) return;
    const isTakeaway = orderTypeRef.current === 'take-away';
    const digits = String(customerPhoneRef_val.current || '').replace(/\D/g, '');
    if (isTakeaway && digits.length < 10) {
      setShowPhoneModal(true);
      return;
    }
    finalizeCheckout();
  }, [finalizeCheckout]);

  // Product code submission
  const handleProductCodeSubmit = useCallback(() => {
    const code = productCodeValRef.current.trim();
    if (!code) return;
    const found = findMenuItemByCode(menuItemsRef.current, code);
    if (!found) {
      showToast(`Item code "${code}" not found`, 'error');
      setProductCode('');
      focusProductCode();
      return;
    }
    setProductCode('');
    addItemToCart(found, true);
  }, [addItemToCart, showToast, focusProductCode]);

  // Voice widget event handlers
  useEffect(() => {
    const u1 = eventBus.on('add_to_cart_cashier', (payload) => {
      const target =
        findMenuItemByCode(menuItemsRef.current, payload?.item_code || payload?.id) ||
        menuItemsRef.current.find((m) =>
          String(m.name || '').toLowerCase().includes(String(payload?.name || '').toLowerCase())
        );
      if (target) addItemToCart(target, false);
    });
    const u2 = eventBus.on('print_cashier_bill', () => {
      initiateCheckout();
    });
    const u3 = eventBus.on('print_future_bill', () => {
      setShowFutureModal(true);
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, [addItemToCart, initiateCheckout]);

  // Hardware BackHandler
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showPhoneModal) { setShowPhoneModal(false); return true; }
      if (showFutureModal) { setShowFutureModal(false); return true; }
      if (showInvoiceModal) { setShowInvoiceModal(false); return true; }
      if (showHistoryModal) { setShowHistoryModal(false); return true; }
      if (showAcModal) { setShowAcModal(false); return true; }
      if (showDateRangeModal) { setShowDateRangeModal(false); return true; }
      return false;
    });
    return () => sub.remove();
  }, [showPhoneModal, showFutureModal, showInvoiceModal, showHistoryModal, showAcModal, showDateRangeModal]);

  // Capture-phase Keyboard Shortcuts (F1-F12, Alt+A/7/8, Spacebar Single/Double, Zone Arrows)
  const spaceTimerRef = useRef(null);
  const lastSpaceTimeRef = useRef(0);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const focusZoneItem = (zoneNum, indexNum = 0) => {
      if (zoneNum === 0) {
        const z0 = document.querySelector('[data-zone="0"] select') || document.querySelector('[data-zone="0"]');
        z0?.focus?.();
        return;
      }
      if (zoneNum === 1) {
        productCodeRef.current?.focus?.();
        return;
      }
      if (zoneNum === 2) {
        searchDescRef.current?.focus?.();
        return;
      }
      const candidates = Array.from(document.querySelectorAll(`[data-zone="${zoneNum}"]`));
      if (candidates.length === 0) return;
      const target = candidates[Math.max(0, Math.min(candidates.length - 1, indexNum))];
      target?.focus?.();
    };

    const handleKeyDown = (e) => {
      const key = e.key;

      // Function Keys F1-F12
      if (/^F([1-9]|1[0-2])$/.test(key)) {
        e.preventDefault();
        e.stopPropagation();
        switch (key) {
          case 'F1':
            setOrderType((prev) => (prev === 'dine-in' ? 'take-away' : 'dine-in'));
            return;
          case 'F2':
            removeLastCartItem();
            return;
          case 'F3':
            clearCart();
            return;
          case 'F4':
            setPrintFutureBills((prev) => !prev);
            return;
          case 'F5':
            setShowFutureModal(true);
            return;
          case 'F8':
            extraChargeInputRef.current?.focus?.();
            return;
          case 'F9':
            handlePrintItemCodes();
            return;
          case 'F10':
            handlePrintNonAcHourly();
            return;
          case 'F11':
            handlePrintNonAcItems();
            return;
          case 'F12':
            setDateRangeDefaultType('items');
            setShowDateRangeModal(true);
            return;
          default:
            return;
        }
      }

      // Alt Combos
      if (e.altKey) {
        const lower = key.toLowerCase();
        if (lower === 'a') {
          e.preventDefault();
          e.stopPropagation();
          toggleAcMode();
          return;
        }
        if (key === '7') {
          e.preventDefault();
          e.stopPropagation();
          setOrderType('take-away');
          return;
        }
        if (key === '8') {
          e.preventDefault();
          e.stopPropagation();
          setOrderType('dine-in');
          return;
        }
      }

      // Spacebar Single / Double Press Checkout
      if (key === ' ' || e.code === 'Space') {
        const activeEl = document.activeElement;
        const activeZone = activeEl?.getAttribute?.('data-zone') ?? activeEl?.closest?.('[data-zone]')?.getAttribute?.('data-zone');
        const activeAllowSpace =
          activeEl?.getAttribute?.('data-allow-space') ??
          activeEl?.closest?.('[data-allow-space]')?.getAttribute?.('data-allow-space');

        const ignore = shouldIgnoreSpacebar({
          hasOpenModal: modalsOpenRef.current,
          activeElementTag: activeEl?.tagName,
          activeAllowSpace,
          activeZone,
          productCodeValue: productCodeValRef.current,
        });

        if (ignore) return;

        e.preventDefault();
        e.stopPropagation();

        if (cartRef.current.length === 0) return;

        const now = Date.now();
        if (now - lastSpaceTimeRef.current <= 400) {
          // Double Space -> FutureSaleModal
          if (spaceTimerRef.current) {
            clearTimeout(spaceTimerRef.current);
            spaceTimerRef.current = null;
          }
          lastSpaceTimeRef.current = 0;
          setShowFutureModal(true);
        } else {
          lastSpaceTimeRef.current = now;
          if (spaceTimerRef.current) clearTimeout(spaceTimerRef.current);
          spaceTimerRef.current = setTimeout(() => {
            spaceTimerRef.current = null;
            lastSpaceTimeRef.current = 0;
            if (cartRef.current.length > 0 && !modalsOpenRef.current) {
              initiateCheckout();
            }
          }, 350);
        }
        return;
      }

      // Zone-based Arrow Key Focus Navigation
      if (!modalsOpenRef.current && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(key)) {
        const activeEl = document.activeElement;
        const zoneEl = activeEl?.hasAttribute?.('data-zone') ? activeEl : activeEl?.closest?.('[data-zone]');
        const currentZoneStr = zoneEl?.getAttribute?.('data-zone');

        if (activeEl === document.body && key === 'ArrowDown') {
          e.preventDefault();
          focusZoneItem(1, 0);
          return;
        }

        if (currentZoneStr != null) {
          const currentZone = Number(currentZoneStr);
          if (key === 'ArrowDown' || key === 'ArrowUp') {
            e.preventDefault();
            const nextZ = resolveNextZone(currentZone, key === 'ArrowDown' ? 'down' : 'up', 0, 5);
            focusZoneItem(nextZ, 0);
            return;
          }
          if ((key === 'ArrowLeft' || key === 'ArrowRight') && currentZone >= 3 && activeEl?.tagName !== 'SELECT') {
            e.preventDefault();
            const items = Array.from(document.querySelectorAll(`[data-zone="${currentZone}"]`));
            const curIdx = items.indexOf(zoneEl);
            const delta = key === 'ArrowRight' ? 1 : -1;
            const nextIdx = Math.max(0, Math.min(items.length - 1, (curIdx >= 0 ? curIdx : 0) + delta));
            items[nextIdx]?.focus?.();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      if (spaceTimerRef.current) clearTimeout(spaceTimerRef.current);
    };
  }, [
    removeLastCartItem,
    clearCart,
    toggleAcMode,
    handlePrintItemCodes,
    handlePrintNonAcHourly,
    handlePrintNonAcItems,
    initiateCheckout,
  ]);

  // Derived filtered menu items
  const regions = ['All', 'South Indian', 'North Indian'];
  const categoryNames = useMemo(() => {
    const names = categories.map((c) => c.name || c).filter(Boolean);
    return ['All', ...Array.from(new Set(names))];
  }, [categories]);

  const filteredMenu = useMemo(() => {
    const q = searchDesc.trim().toLowerCase();
    return menuItems.filter((it) => {
      if (selectedRegion !== 'All') {
        const reg = String(it.region || '').toLowerCase();
        if (!reg.includes(selectedRegion.toLowerCase())) return false;
      }
      if (selectedCategory !== 'All') {
        const cat = String(it.category_name || it.category || '').toLowerCase();
        if (cat !== selectedCategory.toLowerCase()) return false;
      }
      if (q) {
        const hay = `${it.name || ''} ${it.item_code || ''} ${it.product_code || ''} ${it.id || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, selectedRegion, selectedCategory, searchDesc]);

  const subtotal = cart.reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 1), 0);
  const extraChargesNum = Number(parseFloat(extraChargesStr || '0') || 0);
  const grandTotal = subtotal + extraChargesNum;
  const totalItemCount = cart.reduce((s, i) => s + Number(i.quantity || 0), 0);

  const greeting = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good Morning!';
    if (hr < 17) return 'Good Afternoon!';
    return 'Good Evening!';
  }, []);

  const hotelInitials = useMemo(() => {
    const words = String(branchInfo.name || 'MD').trim().split(/\s+/);
    if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
    return String(branchInfo.name || 'MD').slice(0, 2).toUpperCase();
  }, [branchInfo.name]);

  const todayDisplayDate = formatDateDDMMYYYY(new Date());

  return (
    <View
      style={styles.root}
      onLayout={(e) => {
        containerWidthRef.current = e.nativeEvent.layout.width;
      }}
    >
      {/* Top White Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.monogramBox}>
            <Text style={styles.monogramText}>{hotelInitials}</Text>
          </View>
          <View>
            <Text style={[styles.hotelTitle, { fontFamily }]}>
              {branchInfo.name}
            </Text>
            <Text style={styles.hotelSub}>
              Counter POS • {greeting} {user?.name || 'Cashier'}
            </Text>
          </View>
        </View>

        <View style={styles.headerCenter}>
          <Text style={styles.billTitle}>
            {t('billNo')}: {nextBillNo}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[
              styles.syncDotPill,
              syncCounts.failed > 0
                ? styles.syncFailed
                : syncCounts.pending > 0
                ? styles.syncPending
                : styles.syncOk,
            ]}
            onPress={() => processSyncQueue(api, refreshAuthToken)}
          >
            {syncCounts.pending > 0 || syncCounts.failed > 0 ? (
              <WifiOff size={12} color="#fff" />
            ) : (
              <CheckCircle2 size={12} color="#16A34A" />
            )}
            <Text
              style={[
                styles.syncDotText,
                syncCounts.pending === 0 && syncCounts.failed === 0 && { color: '#15803D' },
              ]}
            >
              {syncCounts.failed > 0
                ? `Failed: ${syncCounts.failed}`
                : syncCounts.pending > 0
                ? `Pending: ${syncCounts.pending}`
                : t('allSynced')}
            </Text>
          </TouchableOpacity>

          <Text style={styles.metaText}>
            {todayDisplayDate} • Items in cart: {totalItemCount % 1 ? totalItemCount.toFixed(2) : totalItemCount}
          </Text>

          <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
            <LogOut size={14} color="#DC2626" />
            <Text style={styles.logoutText}>{t('logout')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Split Pane Body */}
      <View style={styles.splitBody}>
        {/* Left Pane: Menu Browser (Warm Cream Canvas) */}
        <View style={styles.leftPane}>
          {/* Quick Mode & Report Controls */}
          <View style={styles.toolbar}>
            <View style={styles.orderPickerWrap} dataSet={{ zone: '0' }} ref={orderTypeZoneRef}>
              <Picker
                selectedValue={orderType}
                onValueChange={(val) => setOrderType(val)}
                style={styles.orderPicker}
              >
                <Picker.Item label="[7] Take Away" value="take-away" />
                <Picker.Item label="[8] Dine In" value="dine-in" />
                <Picker.Item label="Delivery" value="delivery" />
              </Picker>
            </View>

            <TouchableOpacity style={styles.quickBtn} onPress={handlePrintNonAcHourly}>
              <Text style={styles.quickBtnText}>{t('hourlyReport')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickBtn} onPress={handlePrintNonAcItems}>
              <Text style={styles.quickBtnText}>{t('itemReport')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickBtn} onPress={handlePrintItemCodes}>
              <Text style={styles.quickBtnText}>{t('itemCodes')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickBtn}
              onPress={async () => {
                await refreshOrders(getBusinessDate());
                setShowHistoryModal(true);
              }}
            >
              <Text style={styles.quickBtnText}>{t('ordersHistory')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickBtn}
              onPress={async () => {
                await refreshOrders(getBusinessDate());
                setShowAcModal(true);
              }}
            >
              <Text style={styles.quickBtnText}>{t('acReport')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickBtn}
              onPress={() => {
                setDateRangeDefaultType('items');
                setShowDateRangeModal(true);
              }}
            >
              <Text style={styles.quickBtnText}>{t('dateRangeReport')}</Text>
            </TouchableOpacity>
          </View>

          {/* Zone 1: Full-width Item Code Input */}
          <TextInput
            ref={productCodeRef}
            style={styles.fullInput}
            value={productCode}
            onChangeText={setProductCode}
            placeholder="Enter item code (e.g. C01)"
            placeholderTextColor="#9CA3AF"
            onSubmitEditing={handleProductCodeSubmit}
            dataSet={{ zone: '1' }}
          />

          {/* Zone 2: Full-width Search Item Input */}
          <TextInput
            ref={searchDescRef}
            style={styles.fullInput}
            value={searchDesc}
            onChangeText={setSearchDesc}
            placeholder="Search item..."
            placeholderTextColor="#9CA3AF"
            dataSet={{ zone: '2', allowSpace: 'true' }}
          />

          {/* Zone 3: Region Filter Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillBar}>
            {regions.map((reg, idx) => (
              <TouchableOpacity
                key={reg}
                style={[styles.pill, selectedRegion === reg && styles.pillActive]}
                onPress={() => setSelectedRegion(reg)}
                dataSet={{ zone: '3', index: String(idx) }}
              >
                <Text style={[styles.pillText, selectedRegion === reg && styles.pillTextActive]}>
                  {reg === 'All' ? t('allRegions') : reg}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Zone 4: Category Filter Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.pillBar}>
            {categoryNames.map((cat, idx) => (
              <TouchableOpacity
                key={cat}
                style={[styles.pill, selectedCategory === cat && styles.pillActive]}
                onPress={() => setSelectedCategory(cat)}
                dataSet={{ zone: '4', index: String(idx) }}
              >
                <Text style={[styles.pillText, selectedCategory === cat && styles.pillTextActive]}>
                  {cat === 'All' ? t('allCategories') : cat}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Zone 5: White Table Card (CODE | ITEM | PRICE) */}
          <View style={styles.menuTableCard}>
            <View style={styles.menuTableHeader}>
              <Text style={[styles.thText, { width: 76 }]}>CODE</Text>
              <Text style={[styles.thText, { flex: 1 }]}>ITEM</Text>
              <Text style={[styles.thText, { width: 110, textAlign: 'right', paddingRight: 42 }]}>PRICE</Text>
            </View>
            <ScrollView style={{ flex: 1 }}>
              {loadingMenu ? (
                <ActivityIndicator style={{ marginTop: 30 }} color="#E59D2C" />
              ) : filteredMenu.length === 0 ? (
                <Text style={styles.emptyMenu}>No menu items match your filter.</Text>
              ) : (
                filteredMenu.map((item, idx) => {
                  const basePrice = Number(item.original_rate ?? item.price ?? 0);
                  const displayPrice = isAC ? basePrice + acSurcharge : basePrice;
                  return (
                    <View key={String(item.id)} style={styles.menuRow}>
                      <Text style={styles.codeCell}>
                        {item.item_code || item.product_code || item.id}
                      </Text>
                      <Text style={styles.menuName}>{item.name}</Text>
                      <Text style={styles.menuPrice}>₹{displayPrice.toFixed(2)}</Text>
                      <TouchableOpacity
                        style={styles.addBtn}
                        onPress={() => addItemToCart(item, false)}
                        dataSet={{ zone: '5', index: String(idx) }}
                      >
                        <Plus size={15} color="#374151" />
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>

        {/* Draggable Resizer */}
        <View
          style={styles.resizer}
          {...panResponder.panHandlers}
          {...(Platform.OS === 'web' ? { onMouseDown: handleResizerMouseDown } : {})}
        >
          <View style={styles.resizerHandle} />
        </View>

        {/* Right Pane: Current Order Cart */}
        <View style={[styles.rightPane, { width: cartWidth }]}>
          <View style={styles.cartHeader}>
            <View>
              <Text style={styles.cartTitle}>Current order</Text>
              <Text style={styles.cartSub}>
                {cart.length} lines • {totalItemCount % 1 ? totalItemCount.toFixed(2) : totalItemCount} items
              </Text>
            </View>
            <TouchableOpacity onPress={clearCart}>
              <Text style={styles.clearLink}>Clear</Text>
            </TouchableOpacity>
          </View>

          {futureSale?.isFutureSale && (
            <View style={styles.futureBanner}>
              <Text style={styles.futureBannerText}>
                Future Sale: {futureSale.deliveryDate} {futureSale.deliveryTime} • {futureSale.name}
              </Text>
            </View>
          )}

          <ScrollView style={styles.cartList}>
            {cart.map((item) => {
              const idKey = String(item.id);
              const draftVal =
                qtyDrafts[idKey] !== undefined ? qtyDrafts[idKey] : String(item.quantity);
              const lineAmt = Number(item.price || 0) * Number(item.quantity || 1);
              return (
                <View key={idKey} style={styles.cartRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cartItemName}>{item.name}</Text>
                    <Text style={styles.cartItemRate}>₹{Number(item.price || 0).toFixed(2)}</Text>
                  </View>

                  <View style={styles.qtyBox}>
                    <TouchableOpacity
                      style={styles.qtyStepBtn}
                      onPress={() => stepCartItemQty(idKey, -1)}
                    >
                      <Minus size={13} color="#374151" />
                    </TouchableOpacity>
                    <TextInput
                      ref={(el) => {
                        qtyInputRefs.current[idKey] = el;
                      }}
                      style={styles.qtyInput}
                      value={draftVal}
                      onChangeText={(txt) => updateCartItemQty(idKey, txt)}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      onSubmitEditing={focusProductCode}
                    />
                    <TouchableOpacity
                      style={styles.qtyStepBtn}
                      onPress={() => stepCartItemQty(idKey, 1)}
                    >
                      <Plus size={13} color="#374151" />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.lineTotal}>₹{lineAmt.toFixed(2)}</Text>
                </View>
              );
            })}
          </ScrollView>

          {/* Footer Options & Totals */}
          <View style={styles.cartFooter}>
            {orderType === 'take-away' && (
              <View style={styles.custCompactRow}>
                <TextInput
                  ref={customerNameRef}
                  style={[styles.custInput, { flex: 1 }]}
                  value={customerName}
                  onChangeText={setCustomerName}
                  placeholder="Name (opt)"
                  placeholderTextColor="#9CA3AF"
                  onSubmitEditing={focusProductCode}
                  dataSet={{ allowSpace: 'true' }}
                />
                <TextInput
                  ref={customerPhoneRef}
                  style={[styles.custInput, { flex: 1.15 }]}
                  value={customerPhone}
                  onChangeText={(txt) => setCustomerPhone(txt.replace(/[^\d+]/g, ''))}
                  placeholder="WhatsApp 10-digit"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="phone-pad"
                  maxLength={13}
                  onSubmitEditing={focusProductCode}
                />
              </View>
            )}

            {/* + Future Sale (left) & Stacked [Alt+A] A/C + [F4] Future Bills (right) */}
            <View style={styles.futureAndFlagsRow}>
              <TouchableOpacity
                style={styles.futureSaleBtn}
                onPress={() => setShowFutureModal(true)}
              >
                <Text style={styles.futureSaleBtnText}>+ Future Sale</Text>
              </TouchableOpacity>

              <View style={styles.flagsStack}>
                <TouchableOpacity style={styles.checkRow} onPress={toggleAcMode}>
                  {isAC ? (
                    <CheckSquare size={15} color="#111827" />
                  ) : (
                    <Square size={15} color="#9CA3AF" />
                  )}
                  <Text style={styles.checkLabel}>[Alt+A] A/C</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.checkRow}
                  onPress={() => setPrintFutureBills((p) => !p)}
                >
                  {printFutureBills ? (
                    <CheckSquare size={15} color="#111827" />
                  ) : (
                    <Square size={15} color="#9CA3AF" />
                  )}
                  <Text style={styles.checkLabel}>[F4] Future Bills</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.payRow}>
              {['Cash', 'UPI', 'Card'].map((pm) => (
                <TouchableOpacity
                  key={pm}
                  style={[styles.payPill, paymentMethod === pm && styles.payPillActive]}
                  onPress={() => setPaymentMethod(pm)}
                >
                  <Text
                    style={[styles.payPillText, paymentMethod === pm && styles.payPillTextActive]}
                  >
                    {pm}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{t('subtotal')}</Text>
              <Text style={styles.summaryVal}>₹{subtotal.toFixed(2)}</Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Extra Charges [F8]</Text>
              <TextInput
                ref={extraChargeInputRef}
                style={styles.extraInput}
                value={extraChargesStr}
                placeholder="0.00"
                placeholderTextColor="#9CA3AF"
                onChangeText={(txt) => setExtraChargesStr(txt.replace(/[^\d.]/g, ''))}
                keyboardType="decimal-pad"
                selectTextOnFocus
                onSubmitEditing={focusProductCode}
              />
            </View>

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>{t('total')}</Text>
              <Text style={styles.totalVal}>₹{grandTotal.toFixed(2)}</Text>
            </View>

            <TouchableOpacity
              style={[styles.chargeBtn, cart.length === 0 && styles.chargeBtnIdle]}
              onPress={initiateCheckout}
              disabled={cart.length === 0}
            >
              <Text style={styles.chargeBtnText}>
                {t('charge')} ₹{grandTotal.toFixed(2)}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Non-blocking Floating Toast */}
      {toast && (
        <View
          style={[
            styles.toast,
            toast.type === 'success'
              ? { backgroundColor: COLORS.success }
              : toast.type === 'warning'
              ? { backgroundColor: COLORS.warning }
              : toast.type === 'error'
              ? { backgroundColor: COLORS.danger }
              : { backgroundColor: COLORS.primary },
          ]}
        >
          <Text style={styles.toastText}>{toast.message}</Text>
        </View>
      )}

      {/* Modals */}
      <TakeawayPhoneModal
        visible={showPhoneModal}
        initialPhone={customerPhone}
        onConfirmAndSend={(digits) => {
          setShowPhoneModal(false);
          finalizeCheckout(digits, false);
        }}
        onPrintOnly={() => {
          setShowPhoneModal(false);
          finalizeCheckout('', true);
        }}
        onCancel={() => {
          setShowPhoneModal(false);
          focusProductCode();
        }}
      />

      <FutureSaleModal
        visible={showFutureModal}
        initialValue={futureSale}
        onSave={(val) => {
          setFutureSale(val);
          if (val.name) setCustomerName(val.name);
          if (val.phone) setCustomerPhone(val.phone);
          setOrderType('delivery');
          setShowFutureModal(false);
          focusProductCode();
        }}
        onClose={() => {
          setShowFutureModal(false);
          focusProductCode();
        }}
      />

      <InvoiceModal
        visible={showInvoiceModal}
        bill={activeInvoiceBill}
        onPrint={async (bill) => {
          await printThermalHtml(buildBillThermalHtml(bill));
        }}
        onResendWhatsApp={async (bill) => {
          const res = await dispatchWhatsAppBill(bill);
          showToast(
            res.success ? 'WhatsApp receipt sent!' : `WhatsApp failed: ${res.error}`,
            res.success ? 'success' : 'error'
          );
        }}
        onClose={() => {
          setShowInvoiceModal(false);
          focusProductCode();
        }}
      />

      <OrderHistoryModal
        visible={showHistoryModal}
        orders={allOrders}
        onFilterDate={(d) => refreshOrders(d)}
        onShowBill={(ord) => {
          const dt = parseOrderDate(getOrderTimestamp(ord));
          const mapped = {
            billNo: ord.bill_no || ord.bill_number || ord.billNo || '-',
            hotel: branchInfo,
            dateStr: `${formatDateDDMMYYYY(dt)} ${dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`,
            dateShort: formatDateDDMMYYYY(dt),
            timeStr: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
            orderType: ord.order_type || ord.orderType || 'take-away',
            paymentMethod: ord.payment_method || ord.paymentMethod || 'Cash',
            isAC: Boolean(ord.is_ac || ord.isAC),
            customerName: ord.customer_name || ord.customerName || '',
            customerPhone: ord.customer_phone || ord.customerPhone || '',
            items: extractOrderItems(ord),
            extraCharges: Number(ord.extra_charges || 0),
            subtotal: Number(ord.total_amount || 0) - Number(ord.extra_charges || 0),
            total: Number(ord.total_amount || 0),
          };
          setActiveInvoiceBill(mapped);
          setShowHistoryModal(false);
          setShowInvoiceModal(true);
        }}
        onClose={() => {
          setShowHistoryModal(false);
          focusProductCode();
        }}
      />

      <AcReportModal
        visible={showAcModal}
        orders={allOrders}
        onPrintAcHourly={async (acOrders) => {
          const { rows, totalRevenue } = aggregateHourlySales(acOrders);
          await printThermalHtml(
            buildHourlyReportHtml("Today's AC Hourly Sales", rows, totalRevenue, branchInfo)
          );
        }}
        onPrintAcItems={async (acOrders) => {
          const { rows, totalRevenue } = aggregateItemWiseSales(acOrders);
          await printThermalHtml(
            buildItemWiseReportHtml("Today's AC Item-Wise Sales", rows, totalRevenue, branchInfo)
          );
        }}
        onClose={() => {
          setShowAcModal(false);
          focusProductCode();
        }}
      />

      <DateRangeModal
        visible={showDateRangeModal}
        defaultReportType={dateRangeDefaultType}
        onPrintRange={handlePrintDateRange}
        onClose={() => {
          setShowDateRangeModal(false);
          focusProductCode();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FAF9F6',
    ...(Platform.OS === 'web' ? { height: '100vh', maxHeight: '100vh', overflow: 'hidden' } : {}),
  },
  header: {
    flexShrink: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  monogramBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  monogramText: { color: '#374151', fontSize: 12, fontWeight: '800' },
  hotelTitle: { color: '#111827', fontSize: 14, fontWeight: '700' },
  hotelSub: { color: '#6B7280', fontSize: 11, marginTop: 1 },
  headerCenter: { flex: 1, alignItems: 'center' },
  billTitle: { color: '#111827', fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  headerRight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12, flex: 1 },
  syncDotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  syncOk: { backgroundColor: '#DCFCE7' },
  syncPending: { backgroundColor: '#D97706' },
  syncFailed: { backgroundColor: '#DC2626' },
  syncDotText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  metaText: { color: '#6B7280', fontSize: 12, fontWeight: '500' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  logoutText: { color: '#DC2626', fontSize: 12.5, fontWeight: '700' },

  splitBody: { flex: 1, flexDirection: 'row', minHeight: 0, overflow: 'hidden' },
  leftPane: { flex: 1, minWidth: 360, minHeight: 0, overflow: 'hidden', padding: 16, backgroundColor: '#FAF9F6' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  orderPickerWrap: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  orderPicker: { width: 150, height: 34, fontSize: 12.5, color: '#111827' },
  quickBtn: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#EFF4FA',
  },
  quickBtnText: { fontSize: 12.5, fontWeight: '600', color: '#1F2937' },

  fullInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13.5,
    color: '#111827',
    marginBottom: 10,
  },

  pillBar: { maxHeight: 40, marginBottom: 10 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginRight: 8,
    height: 34,
    justifyContent: 'center',
  },
  pillActive: { backgroundColor: '#FFFFFF', borderColor: '#9CA3AF' },
  pillText: { fontSize: 12, fontWeight: '600', color: '#4B5563' },
  pillTextActive: { color: '#111827', fontWeight: '700' },

  menuTableCard: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  menuTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FAF9F6',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  thText: { fontSize: 11, fontWeight: '700', color: '#6B7280', letterSpacing: 0.4 },
  emptyMenu: { textAlign: 'center', color: '#6B7280', padding: 30 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  codeCell: { width: 76, fontSize: 13, color: '#6B7280', fontWeight: '500' },
  menuName: { flex: 1, fontSize: 14, fontWeight: '600', color: '#111827' },
  menuPrice: { fontSize: 13.5, fontWeight: '600', color: '#374151', marginRight: 14 },
  addBtn: {
    backgroundColor: '#FFFFFF',
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },

  resizer: {
    width: 8,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#E5E7EB',
    cursor: 'col-resize',
  },
  resizerHandle: { width: 3, height: 42, borderRadius: 2, backgroundColor: '#9CA3AF' },

  rightPane: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    minWidth: 280,
    height: '100%',
    minHeight: 0,
    overflow: 'hidden',
  },
  cartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  cartTitle: { fontSize: 16, fontWeight: '700', color: '#111827' },
  cartSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  clearLink: { fontSize: 12.5, fontWeight: '600', color: '#6B7280', paddingTop: 2 },

  futureBanner: { backgroundColor: '#FEF3C7', padding: 8, borderRadius: 8, marginTop: 8 },
  futureBannerText: { fontSize: 12, fontWeight: '600', color: '#92400E' },

  cartList: { flex: 1, minHeight: 0, paddingVertical: 6 },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  cartItemName: { fontSize: 13.5, fontWeight: '600', color: '#111827' },
  cartItemRate: { fontSize: 11.5, color: '#6B7280' },
  qtyBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  qtyStepBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  qtyInput: {
    width: 46,
    height: 28,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 6,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 13,
    color: '#111827',
  },
  lineTotal: { fontSize: 13.5, fontWeight: '700', color: '#111827', minWidth: 64, textAlign: 'right' },

  cartFooter: {
    flexShrink: 0,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    gap: 11,
  },
  custCompactRow: { flexDirection: 'row', gap: 6 },
  custInput: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
    fontSize: 12,
    color: '#111827',
  },
  futureAndFlagsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  futureSaleBtn: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  futureSaleBtnText: { fontSize: 12.5, fontWeight: '600', color: '#1F2937' },
  flagsStack: { gap: 6, alignItems: 'flex-start' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkLabel: { fontSize: 12, fontWeight: '500', color: '#374151' },

  payRow: { flexDirection: 'row', gap: 6 },
  payPill: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  payPillActive: { backgroundColor: '#111827', borderColor: '#111827' },
  payPillText: { fontSize: 11.5, fontWeight: '600', color: '#4B5563' },
  payPillTextActive: { color: '#FFFFFF' },

  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  summaryVal: { fontSize: 13.5, fontWeight: '600', color: '#111827' },
  extraInput: {
    width: 82,
    borderWidth: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#D1D5DB',
    paddingHorizontal: 4,
    paddingVertical: 3,
    textAlign: 'right',
    fontWeight: '600',
    fontSize: 13,
    color: '#111827',
    backgroundColor: 'transparent',
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 },
  totalLabel: { fontSize: 16, fontWeight: '800', color: '#111827' },
  totalVal: { fontSize: 17, fontWeight: '800', color: '#111827' },
  chargeBtn: {
    backgroundColor: '#111827',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  chargeBtnIdle: { backgroundColor: '#111827', opacity: 0.95 },
  chargeBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },

  toast: {
    position: 'absolute',
    bottom: 24,
    left: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    zIndex: 1000,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  toastText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
