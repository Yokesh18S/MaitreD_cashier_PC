import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Modal, StyleSheet, Platform, Vibration } from 'react-native';
import { Bell, X, ArrowRight } from 'lucide-react-native';
import { api } from '../../services/api';
import { COLORS } from '../../utils/theme';

const STATUS_COLUMNS = ['Pending', 'Preparing', 'Ready', 'Served'];

function playKdsChime() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (_) {}
  } else {
    try {
      Vibration.vibrate(250);
    } catch (_) {}
  }
}

export default function OrdersManagement({ restaurantId }) {
  const [orders, setOrders] = useState([]);
  const [modeFilter, setModeFilter] = useState('dine-in');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const seenIdsRef = useRef(new Set());
  const firstLoadRef = useRef(true);

  const loadLiveOrders = useCallback(async () => {
    try {
      const res = await api.get('/orders/live', { params: { restaurant_id: restaurantId } });
      const list = Array.isArray(res.data) ? res.data : res.data?.orders || [];
      const newIncoming = list.some((o) => !seenIdsRef.current.has(String(o.id)));
      list.forEach((o) => seenIdsRef.current.add(String(o.id)));
      if (!firstLoadRef.current && newIncoming) {
        playKdsChime();
      }
      firstLoadRef.current = false;
      setOrders(list);
    } catch (_) {}
  }, [restaurantId]);

  useEffect(() => {
    loadLiveOrders();
    const t = setInterval(loadLiveOrders, 8000);
    return () => clearInterval(t);
  }, [loadLiveOrders]);

  const advanceStatus = async (order, nextStatus) => {
    try {
      await api.patch(`/orders/${order.id}/status`, { status: nextStatus });
      loadLiveOrders();
    } catch (_) {}
  };

  const togglePaymentStatus = async (order) => {
    const nextPay = order.payment_status === 'Paid' ? 'Pending' : 'Paid';
    try {
      await api.patch(`/orders/${order.id}/payment-status`, { payment_status: nextPay });
      loadLiveOrders();
    } catch (_) {}
  };

  const filtered = orders.filter((o) => {
    const t = String(o.order_type || 'dine-in').toLowerCase();
    return t === modeFilter;
  });

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.modeTabs}>
          {[
            { id: 'dine-in', label: 'Dine-In' },
            { id: 'take-away', label: 'Takeaway' },
            { id: 'delivery', label: 'Delivery' },
          ].map((m) => (
            <TouchableOpacity
              key={m.id}
              style={[styles.modeTab, modeFilter === m.id && styles.modeTabActive]}
              onPress={() => setModeFilter(m.id)}
            >
              <Text style={[styles.modeText, modeFilter === m.id && styles.modeTextActive]}>{m.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Bell size={16} color={COLORS.accent} />
          <Text style={{ fontSize: 12, color: COLORS.textMuted, fontWeight: '600' }}>Live KDS Auto-Polling</Text>
        </View>
      </View>

      <View style={styles.kanban}>
        {STATUS_COLUMNS.map((col, colIdx) => {
          const colLabel = col === 'Served' && modeFilter !== 'dine-in' ? 'Picked Up' : col;
          const colOrders = filtered.filter((o) => {
            const st = String(o.status || 'Pending').toLowerCase();
            if (col === 'Served') return st === 'served' || st === 'picked up' || st === 'completed';
            return st === col.toLowerCase();
          });
          const nextCol = STATUS_COLUMNS[colIdx + 1];

          return (
            <View key={col} style={styles.column}>
              <View style={styles.colHeader}>
                <Text style={styles.colTitle}>{colLabel}</Text>
                <View style={styles.countBadge}><Text style={styles.countTxt}>{colOrders.length}</Text></View>
              </View>
              <ScrollView>
                {colOrders.map((ord) => (
                  <TouchableOpacity key={String(ord.id)} style={styles.card} onPress={() => setSelectedOrder(ord)}>
                    <View style={styles.cardTop}>
                      <Text style={styles.billNo}>#{ord.bill_number || ord.id}</Text>
                      <TouchableOpacity
                        style={[styles.payBadge, ord.payment_status === 'Paid' ? styles.paid : styles.unpaid]}
                        onPress={() => togglePaymentStatus(ord)}
                      >
                        <Text style={styles.payTxt}>{ord.payment_status || 'Pending'}</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.cardSub}>{ord.table_number || ord.customer_name || modeFilter}</Text>
                    <Text style={styles.cardAmt}>₹{Number(ord.total_amount || 0).toFixed(2)}</Text>
                    {nextCol && (
                      <TouchableOpacity
                        style={styles.moveBtn}
                        onPress={() => advanceStatus(ord, nextCol === 'Served' && modeFilter !== 'dine-in' ? 'Picked Up' : nextCol)}
                      >
                        <Text style={styles.moveTxt}>Move to {nextCol === 'Served' && modeFilter !== 'dine-in' ? 'Picked Up' : nextCol}</Text>
                        <ArrowRight size={12} color="#fff" />
                      </TouchableOpacity>
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          );
        })}
      </View>

      <Modal visible={!!selectedOrder} transparent animationType="fade" onRequestClose={() => setSelectedOrder(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>KOT Details — #{selectedOrder?.bill_number || selectedOrder?.id}</Text>
              <TouchableOpacity onPress={() => setSelectedOrder(null)}><X size={20} color={COLORS.textMuted} /></TouchableOpacity>
            </View>
            {(selectedOrder?.items || []).map((it, i) => (
              <View key={i} style={styles.kotRow}>
                <Text style={styles.kotItem}>{it.name || it.item_name}</Text>
                <Text style={styles.kotQty}>x {it.quantity}</Text>
              </View>
            ))}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modeTabs: { flexDirection: 'row', gap: 8 },
  modeTab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border },
  modeTabActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  modeText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  modeTextActive: { color: '#fff' },
  kanban: { flex: 1, flexDirection: 'row', gap: 12 },
  column: { flex: 1, backgroundColor: '#E2E8F0', borderRadius: 12, padding: 10 },
  colHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  colTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  countBadge: { backgroundColor: '#fff', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  countTxt: { fontSize: 12, fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: COLORS.border },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  billNo: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  payBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  paid: { backgroundColor: COLORS.successLight },
  unpaid: { backgroundColor: COLORS.warningLight },
  payTxt: { fontSize: 11, fontWeight: '700' },
  cardSub: { fontSize: 12, color: COLORS.textMuted },
  cardAmt: { fontSize: 14, fontWeight: '800', color: COLORS.accent, marginTop: 4 },
  moveBtn: { marginTop: 8, backgroundColor: COLORS.accent, borderRadius: 6, paddingVertical: 6, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  moveTxt: { color: '#fff', fontSize: 11, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 400, backgroundColor: '#fff', borderRadius: 14, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  kotRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  kotItem: { fontSize: 14, fontWeight: '600' },
  kotQty: { fontSize: 14, fontWeight: '800', color: COLORS.accent },
});
