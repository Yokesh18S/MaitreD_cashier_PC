import React, { useState } from 'react';
import { Modal, View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { Printer, MessageCircle, X, Receipt } from 'lucide-react-native';
import { COLORS } from '../../utils/theme';

export default function InvoiceModal({ visible, bill, onPrint, onResendWhatsApp, onClose }) {
  const [phoneOverride, setPhoneOverride] = useState('');
  if (!visible || !bill) return null;

  const hotel = bill.hotel || {};
  const items = Array.isArray(bill.items) ? bill.items : [];
  const targetPhone = phoneOverride.trim() || bill.customerPhone || '';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Receipt size={20} color={COLORS.accent} />
              <Text style={styles.title}>Invoice Preview — Bill #{bill.billNo}</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <X size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.receiptBox}>
            <Text style={styles.hotelName}>{hotel.name || 'New Hotel'}</Text>
            {hotel.branchName ? <Text style={styles.metaCenter}>{hotel.branchName}</Text> : null}
            {hotel.address ? <Text style={styles.metaCenter}>{hotel.address}</Text> : null}
            {hotel.phone ? <Text style={styles.metaCenter}>Ph: {hotel.phone}</Text> : null}
            {hotel.gstin ? <Text style={styles.metaCenter}>GSTIN: {hotel.gstin}</Text> : null}
            {hotel.fssai ? <Text style={styles.metaCenter}>FSSAI: {hotel.fssai}</Text> : null}

            <View style={styles.divider} />
            <Text style={styles.meta}>Bill No: {bill.billNo} | {bill.dateStr}</Text>
            <Text style={styles.meta}>
              Mode: {bill.orderModeLabel || bill.orderType} ({bill.isAC ? 'AC' : 'NON-AC'}) | Pay: {bill.paymentMethod}
            </Text>
            {bill.customerName ? <Text style={styles.meta}>Customer: {bill.customerName}</Text> : null}
            {bill.customerPhone ? <Text style={styles.meta}>Phone: {bill.customerPhone}</Text> : null}

            <View style={styles.divider} />
            {items.map((it, idx) => {
              const qty = Number(it.quantity || 1);
              const rate = Number(it.price || it.rate || 0);
              return (
                <View key={idx} style={styles.itemRow}>
                  <Text style={styles.itemName}>{it.name || it.item_name} x {qty}</Text>
                  <Text style={styles.itemAmt}>₹{(qty * rate).toFixed(2)}</Text>
                </View>
              );
            })}
            <View style={styles.divider} />
            <View style={styles.itemRow}>
              <Text style={styles.meta}>Subtotal</Text>
              <Text style={styles.meta}>₹{Number(bill.subtotal || 0).toFixed(2)}</Text>
            </View>
            {Number(bill.extraCharges || 0) > 0 && (
              <View style={styles.itemRow}>
                <Text style={styles.meta}>Extra Charges</Text>
                <Text style={styles.meta}>₹{Number(bill.extraCharges).toFixed(2)}</Text>
              </View>
            )}
            <View style={[styles.itemRow, { marginTop: 4 }]}>
              <Text style={styles.totalLabel}>GRAND TOTAL</Text>
              <Text style={styles.totalVal}>₹{Number(bill.total || 0).toFixed(2)}</Text>
            </View>
          </ScrollView>

          <View style={styles.waRow}>
            <TextInput
              style={styles.waInput}
              value={phoneOverride}
              onChangeText={setPhoneOverride}
              placeholder={bill.customerPhone || 'Enter 10-digit phone to WhatsApp'}
              keyboardType="phone-pad"
              dataSet={{ allowSpace: 'true' }}
            />
            <TouchableOpacity
              style={styles.waBtn}
              onPress={() => onResendWhatsApp?.({ ...bill, customerPhone: targetPhone })}
            >
              <MessageCircle size={16} color="#fff" />
              <Text style={styles.btnText}>Send WhatsApp</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
              <Text style={styles.secondaryText}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => onPrint?.(bill)}>
              <Printer size={16} color="#fff" />
              <Text style={styles.btnText}>Reprint Thermal</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 460, backgroundColor: '#fff', borderRadius: 14, padding: 20, borderWidth: 1, borderColor: COLORS.border },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  receiptBox: { maxHeight: 330, backgroundColor: '#FAFAFA', borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 14, marginBottom: 12 },
  hotelName: { fontSize: 16, fontWeight: '800', textAlign: 'center', color: COLORS.text },
  metaCenter: { fontSize: 11, textAlign: 'center', color: COLORS.textMuted },
  meta: { fontSize: 12, color: COLORS.text, marginBottom: 2 },
  divider: { borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#CBD5E1', marginVertical: 8 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  itemName: { fontSize: 12, color: COLORS.text, flex: 1 },
  itemAmt: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  totalLabel: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  totalVal: { fontSize: 15, fontWeight: '800', color: COLORS.accent },
  waRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  waInput: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  waBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.success, paddingHorizontal: 12, borderRadius: 8 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  secondaryBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  secondaryText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: COLORS.accent },
  btnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
});
