import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { CalendarClock, X, Check } from 'lucide-react-native';
import { getBusinessDate } from '../../services/billCounter';
import { COLORS } from '../../utils/theme';

export default function FutureSaleModal({ visible, initialValue, onSave, onClose }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(getBusinessDate());
  const [deliveryTime, setDeliveryTime] = useState('07:30 PM');

  useEffect(() => {
    if (visible) {
      setName(initialValue?.name || '');
      setPhone(initialValue?.phone || '');
      setAddress(initialValue?.address || '');
      setDeliveryDate(initialValue?.deliveryDate || getBusinessDate());
      setDeliveryTime(initialValue?.deliveryTime || '07:30 PM');
    }
  }, [visible, initialValue]);

  const handleConfirm = () => {
    onSave?.({
      isFutureSale: true,
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      deliveryDate: deliveryDate.trim(),
      deliveryTime: deliveryTime.trim(),
    });
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CalendarClock size={20} color={COLORS.accent} />
              <Text style={styles.title}>Future Sale / Delivery Details</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <X size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 420 }}>
            <Text style={styles.label}>Customer Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Customer full name"
              dataSet={{ allowSpace: 'true' }}
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="10-digit mobile"
              keyboardType="phone-pad"
              dataSet={{ allowSpace: 'true' }}
            />

            <Text style={styles.label}>Delivery Address</Text>
            <TextInput
              style={[styles.input, { height: 70 }]}
              value={address}
              onChangeText={setAddress}
              placeholder="Full delivery address"
              multiline
              dataSet={{ allowSpace: 'true' }}
            />

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Delivery Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={deliveryDate}
                  onChangeText={setDeliveryDate}
                  placeholder="2026-12-02"
                  dataSet={{ allowSpace: 'true' }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Time (HH:MM AM/PM)</Text>
                <TextInput
                  style={styles.input}
                  value={deliveryTime}
                  onChangeText={setDeliveryTime}
                  placeholder="07:30 PM"
                  dataSet={{ allowSpace: 'true' }}
                />
              </View>
            </View>
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleConfirm}>
              <Check size={16} color="#fff" />
              <Text style={styles.primaryText}>Save & Apply to Order</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 480, backgroundColor: '#fff', borderRadius: 14, padding: 22, borderWidth: 1, borderColor: COLORS.border },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginBottom: 5, marginTop: 8 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  secondaryBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  secondaryText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: COLORS.accent },
  primaryText: { fontSize: 13, fontWeight: '700', color: '#fff' },
});
