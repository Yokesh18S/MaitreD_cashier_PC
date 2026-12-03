import React from 'react';
import { Modal, View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Snowflake, Printer, X } from 'lucide-react-native';
import { isOrderAC, getOrderTotal, getOrderTimestamp, formatTime12h } from '../../utils/reportUtils';
import { COLORS } from '../../utils/theme';

export default function AcReportModal({ visible, orders = [], onPrintAcHourly, onPrintAcItems, onClose }) {
  if (!visible) return null;

  const acOrders = orders.filter(isOrderAC);
  const totalRevenue = acOrders.reduce((s, o) => s + getOrderTotal(o), 0);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Snowflake size={20} color="#0284C7" />
              <Text style={styles.title}>AC Hall Sales Report</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <X size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>AC Bills</Text>
              <Text style={styles.kpiVal}>{acOrders.length}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>AC Revenue</Text>
              <Text style={styles.kpiVal}>₹{totalRevenue.toFixed(2)}</Text>
            </View>
          </View>

          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.printBtn} onPress={() => onPrintAcHourly?.(acOrders)}>
              <Printer size={16} color="#fff" />
              <Text style={styles.printBtnText}>Print AC Hourly</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.printBtn, { backgroundColor: COLORS.primary }]} onPress={() => onPrintAcItems?.(acOrders)}>
              <Printer size={16} color="#fff" />
              <Text style={styles.printBtnText}>Print AC Item-Wise</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 320 }}>
            {acOrders.length === 0 ? (
              <Text style={styles.empty}>No AC orders recorded for today.</Text>
            ) : (
              acOrders.map((o, idx) => (
                <View key={o.client_order_id || o.id || idx} style={styles.row}>
                  <View>
                    <Text style={styles.rowTitle}>Bill #{o.bill_number || o.billNo || '-'}</Text>
                    <Text style={styles.rowSub}>{formatTime12h(getOrderTimestamp(o))} • {o.payment_method || 'Cash'}</Text>
                  </View>
                  <Text style={styles.rowAmt}>₹{getOrderTotal(o).toFixed(2)}</Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 560, backgroundColor: '#fff', borderRadius: 14, padding: 20, borderWidth: 1, borderColor: COLORS.border },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  kpiRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  kpiCard: { flex: 1, backgroundColor: '#F0F9FF', borderRadius: 10, padding: 14, borderWidth: 1, borderColor: '#BAE6FD' },
  kpiLabel: { fontSize: 12, fontWeight: '600', color: '#0369A1' },
  kpiVal: { fontSize: 22, fontWeight: '800', color: '#0C4A6E', marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  printBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#0284C7', paddingVertical: 10, borderRadius: 8 },
  printBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  empty: { textAlign: 'center', color: COLORS.textMuted, padding: 24 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  rowTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 12, color: COLORS.textMuted },
  rowAmt: { fontSize: 14, fontWeight: '800', color: COLORS.accent },
});
