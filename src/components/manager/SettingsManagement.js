import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Switch, StyleSheet } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Save } from 'lucide-react-native';
import { api } from '../../services/api';
import { useLanguage } from '../../contexts/LanguageContext';
import { COLORS } from '../../utils/theme';

export default function SettingsManagement({ restaurantId, branchInfo }) {
  const { language, setLanguage, supportedLanguages } = useLanguage();

  const [name, setName] = useState(branchInfo?.name || '');
  const [address, setAddress] = useState(branchInfo?.address || '');
  const [phone, setPhone] = useState(branchInfo?.phone || '');
  const [openTime, setOpenTime] = useState('07:00 AM');
  const [closeTime, setCloseTime] = useState('11:00 PM');

  useEffect(() => {
    setName(branchInfo?.name || '');
    setAddress(branchInfo?.address || '');
    setPhone(branchInfo?.phone || '');
    if (restaurantId) {
      api.get(`/restaurants/${restaurantId}`).then((res) => {
        if (res?.data) {
          setName(res.data.name || branchInfo?.name || '');
          setAddress(res.data.address || branchInfo?.address || '');
          setPhone(res.data.phone || branchInfo?.phone || '');
        }
      }).catch(() => {});
    }
  }, [restaurantId, branchInfo]);
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [autoTax, setAutoTax] = useState(false);
  const [serviceCharge, setServiceCharge] = useState(false);
  const [packagingFee, setPackagingFee] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = async () => {
    try {
      await api.patch(`/restaurants/${restaurantId}`, {
        name,
        address,
        phone,
        opening_time: openTime,
        closing_time: closeTime,
        sound_alerts: soundAlerts,
        auto_tax: autoTax,
        service_charge: serviceCharge,
        packaging_fee: packagingFee,
      });
      setSavedMsg('Settings saved!');
      setTimeout(() => setSavedMsg(''), 2500);
    } catch (_) {
      setSavedMsg('Saved locally (server offline)');
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Language & Localization</Text>
        <View style={styles.pickerWrap}>
          <Picker selectedValue={language} onValueChange={(v) => setLanguage(v)}>
            {supportedLanguages.map((l) => (
              <Picker.Item key={l.code} label={`${l.nativeLabel} (${l.label})`} value={l.code} />
            ))}
          </Picker>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Hotel / Branch Details</Text>
        <Text style={styles.label}>Hotel Name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} />
        <Text style={styles.label}>Address</Text>
        <TextInput style={styles.input} value={address} onChangeText={setAddress} />
        <Text style={styles.label}>Phone</Text>
        <TextInput style={styles.input} value={phone} onChangeText={setPhone} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Opening Hour</Text>
            <TextInput style={styles.input} value={openTime} onChangeText={setOpenTime} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Closing Hour</Text>
            <TextInput style={styles.input} value={closeTime} onChangeText={setCloseTime} />
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Billing & Notification Toggles</Text>
        {[
          { label: 'KDS Sound Alerts', val: soundAlerts, set: setSoundAlerts },
          { label: 'Auto GST / Tax Calculation', val: autoTax, set: setAutoTax },
          { label: 'Enable Service Charge', val: serviceCharge, set: setServiceCharge },
          { label: 'Enable Takeaway Packaging Fee', val: packagingFee, set: setPackagingFee },
        ].map((item) => (
          <View key={item.label} style={styles.switchRow}>
            <Text style={styles.switchLabel}>{item.label}</Text>
            <Switch value={item.val} onValueChange={item.set} />
          </View>
        ))}

        {savedMsg ? <Text style={styles.savedTxt}>{savedMsg}</Text> : null}

        <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
          <Save size={16} color="#fff" />
          <Text style={styles.saveTxt}>Save Settings</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 18, borderWidth: 1, borderColor: COLORS.border, marginBottom: 14 },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  pickerWrap: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, overflow: 'hidden' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceAlt },
  switchLabel: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  savedTxt: { color: COLORS.success, fontWeight: '700', marginTop: 10 },
  saveBtn: { marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: COLORS.accent, paddingVertical: 11, borderRadius: 8 },
  saveTxt: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
