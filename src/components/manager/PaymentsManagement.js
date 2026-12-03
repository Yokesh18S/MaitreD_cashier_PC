import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { api } from '../../services/api';
import { getBusinessDate } from '../../services/billCounter';
import { getOrderTotal, getOrderTimestamp, formatTime12h } from '../../utils/reportUtils';
import { COLORS } from '../../utils/theme';

export default function PaymentsManagement({ restaurantId }) {
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/orders', { params: { date: getBusinessDate(), restaurant_id: restaurantId } });
        setOrders(Array.isArray(res.data) ? res.data : res.data?.orders || []);
      } catch (_) {}
    })();
  }, [restaurantId]);

  const totals = orders.reduce(
    (acc, o) => {
      const amt = getOrderTotal(o);
      const method = String(o.payment_method || o.paymentMethod || 'Cash').toLowerCase();
      acc.total += amt;
      if (method.includes('upi')) acc.upi += amt;
      else if (method.includes('card')) acc.card += amt;
      else acc.cash += amt;
      return acc;
    },
    { total: 0, upi: 0, card: 0, cash: 0 }
  );

  return (
    <View style={styles.container}>
      <View style={styles.kpiRow}>
        {[
          { label: 'Total Collection', val: totals.total, color: COLORS.accent },
          { label: 'UPI', val: totals.upi, color: '#7C3AED' },
          { label: 'Card', val: totals.card, color: '#0284C7' },
          { label: 'Cash', val: totals.cash, color: COLORS.success },
        ].map((k) => (
          <View key={k.label} style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{k.label}</Text>
            <Text style={[styles.kpiVal, { color: k.color }]}>₹{k.val.toFixed(2)}</Text>
          </View>
        ))}
      </View>

      <ScrollView style={styles.table}>
        <View style={styles.thRow}>
          <Text style={styles.th}>Bill No</Text>
          <Text style={styles.th}>Time</Text>
          <Text style={styles.th}>Mode</Text>
          <Text style={styles.th}>Method</Text>
          <Text style={styles.th}>Amount</Text>
        </View>
        {orders.map((o, i) => (
          <View key={o.id || i} style={styles.tr}>
            <Text style={[styles.td, { fontWeight: '700' }]}>#{o.bill_number || o.id}</Text>
            <Text style={styles.td}>{formatTime12h(getOrderTimestamp(o))}</Text>
            <Text style={styles.td}>{o.order_type || 'take-away'}</Text>
            <Text style={styles.td}>{o.payment_method || 'Cash'}</Text>
            <Text style={[styles.td, { fontWeight: '800', color: COLORS.accent }]}>₹{getOrderTotal(o).toFixed(2)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  kpiRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  kpiCard: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  kpiVal: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  table: { flex: 1, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 14 },
  thRow: { flexDirection: 'row', borderBottomWidth: 2, borderBottomColor: COLORS.border, paddingBottom: 8, marginBottom: 6 },
  th: { flex: 1, fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  tr: { flexDirection: 'row', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceAlt },
  td: { flex: 1, fontSize: 13, color: COLORS.text },
});
