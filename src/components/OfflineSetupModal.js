import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { FolderOpen, HardDrive, CheckCircle2 } from 'lucide-react-native';
import { COLORS } from '../utils/theme';

export default function OfflineSetupModal({ visible, onComplete }) {
  const [dataDir, setDataDir] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    (async () => {
      if (typeof window !== 'undefined' && window.electronAPI?.getDataDirectory) {
        const dir = await window.electronAPI.getDataDirectory();
        setDataDir(dir || '');
      }
    })();
  }, [visible]);

  const handleChooseFolder = async () => {
    if (!window?.electronAPI?.selectDataDirectory) return;
    setLoading(true);
    try {
      const res = await window.electronAPI.selectDataDirectory();
      if (!res.canceled && res.dataDirectory) {
        setDataDir(res.dataDirectory);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    setLoading(true);
    try {
      if (window?.electronAPI?.completeOfflineSetup) {
        await window.electronAPI.completeOfflineSetup(dataDir);
      }
      onComplete?.(dataDir);
    } finally {
      setLoading(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <HardDrive size={26} color={COLORS.accent} />
            <Text style={styles.title}>Offline POS Storage Setup</Text>
          </View>
          <Text style={styles.desc}>
            Choose a local folder for atomic daily bill counters, offline order queues, and thermal receipt JSON backups.
          </Text>
          <View style={styles.pathBox}>
            <Text style={styles.pathLabel}>Backup & Queue Directory</Text>
            <Text style={styles.pathValue} numberOfLines={2}>
              {dataDir || 'Documents/MaitreD_POS_Data'}
            </Text>
          </View>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleChooseFolder} disabled={loading}>
              <FolderOpen size={18} color={COLORS.primary} />
              <Text style={styles.secondaryBtnText}>Choose Folder</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleConfirm} disabled={loading}>
              <CheckCircle2 size={18} color="#fff" />
              <Text style={styles.primaryBtnText}>Use This Folder</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  title: { fontSize: 19, fontWeight: '700', color: COLORS.text },
  desc: { fontSize: 14, color: COLORS.textMuted, lineHeight: 20, marginBottom: 16 },
  pathBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 18,
  },
  pathLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, textTransform: 'uppercase', marginBottom: 4 },
  pathValue: { fontSize: 13, color: COLORS.text, fontWeight: '600' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#fff',
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '600', color: COLORS.primary },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '600', color: '#fff' },
});
