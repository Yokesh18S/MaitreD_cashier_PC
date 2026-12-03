import React, { useState, useEffect, useRef } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Phone, Printer, MessageCircle, X } from 'lucide-react-native';
import { COLORS } from '../../utils/theme';

export default function TakeawayPhoneModal({
  visible,
  initialPhone = '',
  onConfirmAndSend,
  onPrintOnly,
  onCancel,
}) {
  const [phone, setPhone] = useState(initialPhone || '');
  const inputRef = useRef(null);

  useEffect(() => {
    if (visible) {
      setPhone(initialPhone || '');
      const t = setTimeout(() => {
        inputRef.current?.focus?.();
      }, 60);
      return () => clearTimeout(t);
    }
  }, [visible, initialPhone]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onPrintOnly?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [visible, onPrintOnly]);

  const handleSubmit = () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length >= 10) {
      onConfirmAndSend?.(digits);
    } else {
      onPrintOnly?.();
    }
  };

  if (!visible) return null;

  const digitsCount = phone.replace(/\D/g, '').length;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Phone size={20} color={COLORS.accent} />
              <Text style={styles.title}>WhatsApp Digital Receipt</Text>
            </View>
            <TouchableOpacity onPress={onCancel}>
              <X size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <Text style={styles.desc}>
            Enter 10-digit mobile number to send PDF bill on WhatsApp, or press Escape / Enter with blank to print only.
          </Text>

          <TextInput
            ref={inputRef}
            style={styles.input}
            value={phone}
            onChangeText={(txt) => setPhone(txt.replace(/[^\d+]/g, ''))}
            placeholder="10-digit WhatsApp Mobile Number"
            keyboardType="phone-pad"
            maxLength={13}
            onSubmitEditing={handleSubmit}
            autoFocus
            dataSet={{ allowSpace: 'true' }}
          />

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onPrintOnly}>
              <Printer size={16} color={COLORS.primary} />
              <Text style={styles.secondaryText}>Print Only [Esc]</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmit}>
              <MessageCircle size={16} color="#fff" />
              <Text style={styles.primaryText}>
                {digitsCount >= 10 ? 'Print & Send [Enter]' : 'Print Bill [Enter]'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, backgroundColor: '#fff', borderRadius: 14, padding: 22, borderWidth: 1, borderColor: COLORS.border },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  desc: { fontSize: 13, color: COLORS.textMuted, marginBottom: 14, lineHeight: 19 },
  input: { borderWidth: 1.5, borderColor: COLORS.accent, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, fontWeight: '600', marginBottom: 18 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  secondaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  secondaryText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: COLORS.success },
  primaryText: { fontSize: 13, fontWeight: '700', color: '#fff' },
});
