import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { History, ChevronDown, ChevronUp, Printer, X } from 'lucide-react-native';
import { getBusinessDate } from '../../services/billCounter';
import { getOrderTotal, getOrderTimestamp, isOrderAC, formatTime12h, extractOrderItems } from '../../utils/reportUtils';
import { COLORS } from '../../utils/theme';

export default function OrderHistoryModal({ visible, orders = [], onFilterDate, onShowBill, onClose }) {
  const [dateFilter, setDateFilter] = useState(getBusinessDate());
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    if (visible) {
      onFilterDate?.(dateFilter);
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <History size={20} color={COLORS.accent} />
              <Text style={styles.title}>Order History ({orders.length})</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <X size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.filterRow}>
            <TextInput
              style={styles.dateInput}
              value={dateFilter}
              onChangeText={setDateFilter}
              placeholder="YYYY-MM-DD"
              dataSet={{ allowSpace: 'true' }}
            />
            <TouchableOpacity style={styles.filterBtn} onPress={() => onFilterDate?.(dateFilter)}>
              <Text style={styles.filterBtnText}>Load Date</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 420 }}>
            {orders.length === 0 ? (
              <Text style={styles.empty}>No orders found for {dateFilter}.</Text>
            ) : (
              orders.map((ord, idx) => {
                const key = ord.client_order_id || ord.id || String(idx);
                const expanded = expandedId === key;
                const total = getOrderTotal(ord);
                return (
                  <View key={key} style={styles.orderRow}>
                    <TouchableOpacity
                      style={styles.orderSummary}
                      onPress={() => setExpandedId(expanded ? null : key)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.billTitle}>
                          Bill #{ord.bill_no || ord.bill_number || ord.billNo || '-'} • {ord.order_type || ord.orderType || 'take-away'} {isOrderAC(ord) ? '(AC)' : ''}
                        </Text>
                        <Text style={styles.billSub}>
                          {formatTime12h(getOrderTimestamp(ord))} • {ord.payment_method || ord.paymentMethod || 'Cash'}
                          {ord.customer_name || ord.customerName ? ` • ${ord.customer_name || ord.customerName}` : ''}
                        </Text>
                      </View>
                      <Text style={styles.billAmt}>₹{total.toFixed(2)}</Text>
                      <TouchableOpacity style={styles.showBtn} onPress={() => onShowBill?.(ord)}>
                        <Printer size={14} color="#fff" />
                        <Text style={styles.showBtnText}>Show Bill</Text>
                      </TouchableOpacity>
                      {expanded ? <ChevronUp size={16} color={COLORS.textMuted} /> : <ChevronDown size={16} color={COLORS.textMuted} />}
                    </TouchableOpacity>

                    {expanded && (
                      <View style={styles.itemsList}>
                        {extractOrderItems(ord).map((it, i) => (
                          <View key={i} style={styles.subRow}>
                            <Text style={styles.subText}>
                              {it.name || it.item_name || it.menu_item_name || it.menu_item?.name || 'Item'} x {it.quantity ?? it.qty ?? 1}
                            </Text>
                            <Text style={styles.subText}>
                              ₹{(Number(it.price ?? it.unit_price ?? it.rate ?? it.menu_item?.price ?? 0) * Number(it.quantity ?? it.qty ?? 1)).toFixed(2)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 680, backgroundColor: '#fff', borderRadius: 14, padding: 20, borderWidth: 1, borderColor: COLORS.border },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  filterRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  dateInput: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  filterBtn: { backgroundColor: COLORS.accent, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 8 },
  filterBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  empty: { textAlign: 'center', color: COLORS.textMuted, padding: 24 },
  orderRow: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, marginBottom: 8, overflow: 'hidden' },
  orderSummary: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: '#fff' },
  billTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  billSub: { fontSize: 12, color: COLORS.textMuted },
  billAmt: { fontSize: 15, fontWeight: '800', color: COLORS.accent },
  showBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  showBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  itemsList: { backgroundColor: COLORS.surfaceAlt, padding: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  subRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  subText: { fontSize: 12, color: COLORS.text },
});
