/**
 * Composant Modal de selection de periode avec DatePicker
 * Reutilisable dans tous les ecrans admin
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

import { Icon, Button, Card } from './ui';
import colors from '../theme/colors';
import typography from '../theme/typography';
import { spacing, borderRadius } from '../theme/spacing';

const DateRangePickerModal = ({
  visible,
  onClose,
  onApply,
  initialStartDate,
  initialEndDate,
  title = 'Selectionner une periode',
}) => {
  // S'assurer que les dates sont toujours valides
  const getValidDate = (date) => {
    if (!date) return new Date();
    const d = date instanceof Date ? date : new Date(date);
    return isNaN(d.getTime()) ? new Date() : d;
  };

  const [startDate, setStartDate] = useState(getValidDate(initialStartDate));
  const [endDate, setEndDate] = useState(getValidDate(initialEndDate));
  const [selectingDate, setSelectingDate] = useState('start');
  const [showNativePicker, setShowNativePicker] = useState(false);

  // Réinitialiser les dates quand le modal s'ouvre
  useEffect(() => {
    if (visible) {
      setStartDate(getValidDate(initialStartDate));
      setEndDate(getValidDate(initialEndDate));
      setShowNativePicker(false);
    }
  }, [visible, initialStartDate, initialEndDate]);

  const formatDateDisplay = (date) => {
    if (!date) return '';
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const handleDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      setShowNativePicker(false);
    }

    if (event.type === 'dismissed') {
      return;
    }

    if (selectedDate) {
      if (selectingDate === 'start') {
        setStartDate(selectedDate);
      } else {
        setEndDate(selectedDate);
      }
    }
  };

  const openDatePicker = (type) => {
    setSelectingDate(type);
    setShowNativePicker(true);
  };

  const handleApply = () => {
    if (startDate > endDate) {
      // Swap dates if start is after end
      const temp = startDate;
      setStartDate(endDate);
      setEndDate(temp);
      onApply(endDate, temp);
    } else {
      onApply(startDate, endDate);
    }
  };

  const handleClose = () => {
    setShowNativePicker(false);
    onClose();
  };

  // Presets rapides
  const applyPreset = (days) => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);
    setStartDate(start);
    setEndDate(end);
  };

  return (
    <>
      <Modal
        visible={visible}
        animationType="fade"
        transparent
        statusBarTranslucent={true}
        onRequestClose={handleClose}
      >
        <View style={styles.overlay}>
          <Card style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
              <Icon name="calendar" size={24} color={colors.accent} />
              <Text style={styles.title}>{title}</Text>
            </View>

            {/* Presets rapides */}
            <View style={styles.presetsContainer}>
              <TouchableOpacity style={styles.presetButton} onPress={() => applyPreset(0)}>
                <Text style={styles.presetText}>Aujourd'hui</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.presetButton} onPress={() => applyPreset(7)}>
                <Text style={styles.presetText}>7 jours</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.presetButton} onPress={() => applyPreset(30)}>
                <Text style={styles.presetText}>30 jours</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.presetButton} onPress={() => applyPreset(90)}>
                <Text style={styles.presetText}>3 mois</Text>
              </TouchableOpacity>
            </View>

            {/* Date de début */}
            <View style={styles.dateFieldContainer}>
              <Text style={styles.dateFieldLabel}>Date de debut</Text>
              <TouchableOpacity
                style={[
                  styles.dateFieldButton,
                  selectingDate === 'start' && showNativePicker && styles.dateFieldButtonActive
                ]}
                onPress={() => openDatePicker('start')}
              >
                <Icon name="calendar" size={20} color={colors.accent} />
                <Text style={styles.dateFieldText}>{formatDateDisplay(startDate)}</Text>
                <Icon name="chevronDown" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Date de fin */}
            <View style={styles.dateFieldContainer}>
              <Text style={styles.dateFieldLabel}>Date de fin</Text>
              <TouchableOpacity
                style={[
                  styles.dateFieldButton,
                  selectingDate === 'end' && showNativePicker && styles.dateFieldButtonActive
                ]}
                onPress={() => openDatePicker('end')}
              >
                <Icon name="calendar" size={20} color={colors.accent} />
                <Text style={styles.dateFieldText}>{formatDateDisplay(endDate)}</Text>
                <Icon name="chevronDown" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* DateTimePicker pour iOS (inline) */}
            {Platform.OS === 'ios' && showNativePicker && (
              <View style={styles.iosPickerContainer}>
                <View style={styles.iosPickerHeader}>
                  <Text style={styles.iosPickerTitle}>
                    {selectingDate === 'start' ? 'Date de debut' : 'Date de fin'}
                  </Text>
                  <TouchableOpacity onPress={() => setShowNativePicker(false)}>
                    <Text style={styles.iosPickerDone}>OK</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={selectingDate === 'start' ? startDate : endDate}
                  mode="date"
                  display="inline"
                  onChange={handleDateChange}
                  maximumDate={new Date()}
                  locale="fr-FR"
                  style={styles.iosPicker}
                  themeVariant="light"
                />
              </View>
            )}

            {/* Buttons */}
            <View style={styles.buttonsContainer}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={handleClose}
                style={styles.cancelButton}
              />
              <Button
                title="Appliquer"
                onPress={handleApply}
                icon="check"
                style={styles.applyButton}
              />
            </View>
          </Card>
        </View>
      </Modal>

      {/* DateTimePicker pour Android (modal séparé) */}
      {Platform.OS === 'android' && showNativePicker && (
        <DateTimePicker
          value={selectingDate === 'start' ? startDate : endDate}
          mode="date"
          display="default"
          onChange={handleDateChange}
          maximumDate={new Date()}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  container: {
    width: '100%',
    maxWidth: 400,
    padding: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  presetsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  presetButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  dateFieldContainer: {
    marginBottom: spacing.md,
  },
  dateFieldLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  dateFieldButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  dateFieldButtonActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentBg,
  },
  dateFieldText: {
    ...typography.body1,
    color: colors.textPrimary,
    flex: 1,
  },
  iosPickerContainer: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    overflow: 'hidden',
  },
  iosPickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iosPickerTitle: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  iosPickerDone: {
    ...typography.body1,
    color: colors.accent,
    fontWeight: '700',
  },
  iosPicker: {
    height: 320,
    marginTop: -10,
  },
  buttonsContainer: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  cancelButton: {
    flex: 1,
  },
  applyButton: {
    flex: 1,
  },
});

export default DateRangePickerModal;
