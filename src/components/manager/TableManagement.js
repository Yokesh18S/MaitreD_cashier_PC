import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Switch, Modal, StyleSheet } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Plus, QrCode, Edit2, Trash2, X } from 'lucide-react-native';
import { api } from '../../services/api';
import { COLORS } from '../../utils/theme';

export default function TableManagement({ restaurantId }) {
  const [tables, setTables] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [qrTable, setQrTable] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ table_number: '', capacity: '4', status: 'Vacant', is_active: true });

  const loadTables = useCallback(async () => {
    try {
      const res = await api.get('/tables', { params: { restaurant_id: restaurantId } });
      setTables(Array.isArray(res.data) ? res.data : res.data?.tables || []);
    } catch (_) {}
  }, [restaurantId]);

  useEffect(() => {
    loadTables();
    const timer = setInterval(loadTables, 10000);
    return () => clearInterval(timer);
  }, [loadTables]);

  const counts = {
    Occupied: tables.filter((t) => t.status === 'Occupied').length,
    Vacant: tables.filter((t) => t.status === 'Vacant').length,
    Reserved: tables.filter((t) => t.status === 'Reserved').length,
    Inactive: tables.filter((t) => t.is_active === false).length,
  };

  const openModal = (tbl = null) => {
    setEditing(tbl);
    setForm(
      tbl
        ? {
            table_number: String(tbl.table_number || ''),
            capacity: String(tbl.capacity ?? 4),
            status: tbl.status || 'Vacant',
            is_active: tbl.is_active !== false,
          }
        : { table_number: '', capacity: '4', status: 'Vacant', is_active: true }
    );
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = { ...form, capacity: Number(form.capacity || 4), restaurant_id: restaurantId };
    try {
      if (editing?.id) {
        await api.patch(`/tables/${editing.id}`, payload);
      } else {
        await api.post('/tables', payload);
      }
      setModalOpen(false);
      loadTables();
    } catch (_) {}
  };

  const handleToggleActive = async (tbl) => {
    const next = tbl.is_active === false;
    setTables((prev) => prev.map((x) => (x.id === tbl.id ? { ...x, is_active: next } : x)));
    try {
      await api.patch(`/tables/${tbl.id}`, { is_active: next });
    } catch (_) {}
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/tables/${id}`);
      loadTables();
    } catch (_) {}
  };

  return (
    <View style={styles.container}>
      <View style={styles.summaryRow}>
        {Object.entries(counts).map(([k, v]) => (
          <View key={k} style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{k}</Text>
            <Text style={styles.kpiVal}>{v}</Text>
          </View>
        ))}
        <TouchableOpacity style={styles.addBtn} onPress={() => openModal(null)}>
          <Plus size={16} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '700' }}>Add Table</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.grid}>
        {tables.map((tbl) => (
          <View key={String(tbl.id)} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.tblTitle}>Table {tbl.table_number}</Text>
              <Switch value={tbl.is_active !== false} onValueChange={() => handleToggleActive(tbl)} />
            </View>
            <Text style={styles.tblMeta}>Seats: {tbl.capacity || 4} • {tbl.status || 'Vacant'}</Text>
            <View style={styles.cardBtns}>
              <TouchableOpacity style={styles.qrBtn} onPress={() => setQrTable(tbl)}>
                <QrCode size={14} color={COLORS.accent} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.accent }}>QR</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.iconBtn} onPress={() => openModal(tbl)}>
                <Edit2 size={15} color={COLORS.primary} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.iconBtn} onPress={() => handleDelete(tbl.id)}>
                <Trash2 size={15} color={COLORS.danger} />
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editing ? 'Edit Table' : 'New Table'}</Text>
              <TouchableOpacity onPress={() => setModalOpen(false)}><X size={20} color={COLORS.textMuted} /></TouchableOpacity>
            </View>
            <Text style={styles.label}>Table Number / Name</Text>
            <TextInput style={styles.input} value={form.table_number} onChangeText={(v) => setForm({ ...form, table_number: v })} />
            <Text style={styles.label}>Capacity</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={form.capacity} onChangeText={(v) => setForm({ ...form, capacity: v })} />
            <Text style={styles.label}>Status</Text>
            <Picker selectedValue={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <Picker.Item label="Vacant" value="Vacant" />
              <Picker.Item label="Occupied" value="Occupied" />
              <Picker.Item label="Reserved" value="Reserved" />
            </Picker>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalOpen(false)}><Text>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}><Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={!!qrTable} transparent animationType="fade" onRequestClose={() => setQrTable(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Table {qrTable?.table_number} QR Ordering</Text>
              <TouchableOpacity onPress={() => setQrTable(null)}><X size={20} color={COLORS.textMuted} /></TouchableOpacity>
            </View>
            <View style={{ alignItems: 'center', padding: 20 }}>
              <QrCode size={140} color={COLORS.primary} />
              <Text style={{ marginTop: 12, fontSize: 12, color: COLORS.textMuted }}>
                QR Payload: restaurant={restaurantId}&table={qrTable?.table_number}
              </Text>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 16, alignItems: 'center' },
  kpiCard: { flex: 1, backgroundColor: '#fff', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: COLORS.border },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  kpiVal: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.accent, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { width: 220, backgroundColor: '#fff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: COLORS.border },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tblTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  tblMeta: { fontSize: 12, color: COLORS.textMuted, marginVertical: 6 },
  cardBtns: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  qrBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: COLORS.accentLight, paddingVertical: 6, borderRadius: 6 },
  iconBtn: { padding: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 400, backgroundColor: '#fff', borderRadius: 14, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8, backgroundColor: COLORS.accent },
});
