import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { CalendarRange, Printer, X } from 'lucide-react-native';
import { getBusinessDate } from '../../services/billCounter';
import { COLORS } from '../../utils/theme';

export default function DateRangeModal({ visible, defaultReportType = 'items', onPrintRange, onClose }) {
  const today = getBusinessDate();
  const [reportType, setReportType] = useState(defaultReportType);
  const [acMode, setAcMode] = useState('non-ac'); // 'all' | 'ac' | 'non-ac'
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  useEffect(() => {
    if (visible) {
      setReportType(defaultReportType || 'items');
    }
  }, [visible, defaultReportType]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CalendarRange size={20} color={COLORS.accent} />
              <Text style={styles.title}>Custom Date Range Report</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <X size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Report Type</Text>
          <View style={styles.pillRow}>
            {['items', 'hourly'].map((rt) => (
              <TouchableOpacity
                key={rt}
                style={[styles.pill, reportType === rt && styles.pillActive]}
                onPress={() => setReportType(rt)}
              >
                <Text style={[styles.pillText, reportType === rt && styles.pillTextActive]}>
                  {rt === 'items' ? 'Item-Wise' : 'Hourly'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Hall Filter</Text>
          <View style={styles.pillRow}>
            {[
              { id: 'non-ac', label: 'Non-AC' },
              { id: 'ac', label: 'AC Only' },
              { id: 'all', label: 'All (AC + Non-AC)' },
            ].map((m) => (
              <TouchableOpacity
                key={m.id}
                style={[styles.pill, acMode === m.id && styles.pillActive]}
                onPress={() => setAcMode(m.id)}
              >
                <Text style={[styles.pillText, acMode === m.id && styles.pillTextActive]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>From Date</Text>
              <TextInput
                style={styles.input}
                value={fromDate}
                onChangeText={setFromDate}
                placeholder="YYYY-MM-DD"
                dataSet={{ allowSpace: 'true' }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>To Date</Text>
              <TextInput
                style={styles.input}
                value={toDate}
                onChangeText={setToDate}
                placeholder="YYYY-MM-DD"
                dataSet={{ allowSpace: 'true' }}
              />
            </View>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => onPrintRange?.({ reportType, acMode, fromDate, toDate })}
            >
              <Printer size={16} color="#fff" />
              <Text style={styles.primaryText}>Print Thermal Report</Text>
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
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 10, marginBottom: 6 },
  pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceAlt },
  pillActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  pillText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  pillTextActive: { color: '#fff' },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20 },
  secondaryBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  secondaryText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: COLORS.accent },
  primaryText: { fontSize: 13, fontWeight: '700', color: '#fff' },
});
