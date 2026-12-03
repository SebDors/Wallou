import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { X, Trash2, Edit3, Home, Coffee, PiggyBank, ArrowUpCircle, RotateCcw, Plus, Calendar, ChevronLeft, ChevronRight } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../context/ThemeContext';
import { useBudget } from '../context/BudgetContext';
import { useDialog } from '../context/DialogContext';
import { formatCurrency } from '../services/budgetEngine';
import { PillarId, Transaction, PILLAR_NAMES } from '../types/budget';

export interface TransactionDetailModalProps {
  transaction: Transaction | null;
  visible: boolean;
  onClose: () => void;
  startEditing?: boolean;
}

function formatDateFrInput(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = String(date.getFullYear());
  return `${d}/${m}/${y}`;
}

function parseDateFrInput(str: string): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(str.trim());
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1970 || year > 2100) {
    return null;
  }
  const candidate = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return candidate;
}

export const TransactionDetailModal: React.FC<TransactionDetailModalProps> = ({
  transaction,
  visible,
  onClose,
  startEditing = false,
}) => {
  const { theme } = useTheme();
  const { updateTransaction, deleteTransaction, addTransaction, settings, categories, addCategory } = useBudget();
  const { showConfirm, showError } = useDialog();

  const [isEditing, setIsEditing] = useState(startEditing);
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editPillar, setEditPillar] = useState<PillarId>('needs');
  const [editCategory, setEditCategory] = useState<string>('');
  const [editDate, setEditDate] = useState<Date>(new Date());
  const [editDateInput, setEditDateInput] = useState<string>('');
  const [isAddingCategory, setIsAddingCategory] = useState<boolean>(false);
  const [newCategoryName, setNewCategoryName] = useState<string>('');

  React.useEffect(() => {
    if (transaction) {
      setEditTitle(transaction.title);
      setEditAmount(String(transaction.amount));
      setEditPillar(transaction.pillarId || 'needs');
      setEditCategory(transaction.category || '');
      const initialDate = transaction.date ? new Date(transaction.date) : new Date();
      const safeDate = isNaN(initialDate.getTime()) ? new Date() : initialDate;
      setEditDate(safeDate);
      setEditDateInput(formatDateFrInput(safeDate));
      setIsAddingCategory(false);
      setNewCategoryName('');
      setIsEditing(startEditing);
      setIsRefunding(false);
      setRefundAmount('');
    }
  }, [transaction, startEditing, visible]);

  const applyEditDate = (nextDate: Date) => {
    setEditDate(nextDate);
    setEditDateInput(formatDateFrInput(nextDate));
  };

  const handleDateTextChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    if (text.length < editDateInput.length && !text.endsWith('/') && text.length === 2) {
      formatted = digits.slice(0, 2);
    }
    setEditDateInput(formatted);
    const parsed = parseDateFrInput(formatted);
    if (parsed) {
      setEditDate(parsed);
    }
  };

  const allDisplayCategories = React.useMemo(() => {
    const list = [...(categories || [])];
    if (editCategory && !list.includes(editCategory)) {
      const isDefaultPillar = ['Besoins', 'Envies', 'Épargne', 'Revenu', 'Remboursement'].includes(editCategory);
      if (!isDefaultPillar) {
        list.push(editCategory);
      }
    }
    return list;
  }, [categories, editCategory]);

  if (!transaction) return null;

  const currency = settings?.currency || '€';
  const isIncome = transaction.type === 'income';
  const isRefund = transaction.type === 'refund';

  const getPillarColor = () => {
    if (isIncome) return theme.colors.status.income;
    if (isRefund) return theme.colors.pillar.savings;
    switch (transaction.pillarId) {
      case 'needs':
        return theme.colors.pillar.needs;
      case 'wants':
        return theme.colors.pillar.wants;
      case 'savings':
        return theme.colors.pillar.savings;
      default:
        return theme.colors.text.secondary;
    }
  };

  const getPillarIcon = () => {
    if (isRefunding) return <RotateCcw size={20} color={theme.colors.pillar.savings} />;
    if (isIncome) return <ArrowUpCircle size={20} color={theme.colors.status.income} />;
    if (isRefund) return <RotateCcw size={20} color={theme.colors.pillar.savings} />;
    switch (transaction.pillarId) {
      case 'needs':
        return <Home size={20} color={theme.colors.pillar.needs} />;
      case 'wants':
        return <Coffee size={20} color={theme.colors.pillar.wants} />;
      case 'savings':
        return <PiggyBank size={20} color={theme.colors.pillar.savings} />;
      default:
        return <Home size={20} color={theme.colors.pillar.needs} />;
    }
  };

  const handleDelete = () => {
    showConfirm(
      'Supprimer cette opération ?',
      `Êtes-vous sûr de vouloir supprimer "${transaction.title}" (${formatCurrency(transaction.amount, currency)}) ?`,
      async () => {
        await deleteTransaction(transaction.id);
        onClose();
      },
      'Supprimer',
      true
    );
  };

  const handleSaveEdit = async () => {
    const parsed = parseFloat(editAmount.replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0) {
      showError('Montant invalide', 'Veuillez saisir un montant positif.');
      return;
    }

    const parsedDate = parseDateFrInput(editDateInput);
    if (!parsedDate) {
      showError('Date invalide', 'Veuillez saisir une date valide au format JJ/MM/AAAA.');
      return;
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    const origDate = transaction.date ? new Date(transaction.date) : new Date();
    const finalDate = new Date(
      parsedDate.getFullYear(),
      parsedDate.getMonth(),
      parsedDate.getDate(),
      isNaN(origDate.getTime()) ? 12 : origDate.getHours(),
      isNaN(origDate.getTime()) ? 0 : origDate.getMinutes(),
      isNaN(origDate.getTime()) ? 0 : origDate.getSeconds(),
      0
    );

    const effectivePillar = transaction.type !== 'income' ? editPillar : undefined;
    const finalCategory =
      editCategory.trim() ||
      (transaction.type === 'refund'
        ? 'Remboursement'
        : effectivePillar === 'needs'
        ? 'Besoins'
        : effectivePillar === 'wants'
        ? 'Envies'
        : effectivePillar === 'savings'
        ? 'Épargne'
        : 'Revenu');

    await updateTransaction({
      ...transaction,
      title: editTitle.trim() || transaction.title,
      amount: parsed,
      pillarId: effectivePillar,
      category: finalCategory,
      date: finalDate.toISOString(),
    });
    onClose();
  };

  const handleConfirmRefund = async () => {
    if (!transaction) return;

    const trimmed = refundAmount.trim();
    let newRefundAmount = 0;

    // Allow empty or 0 to reset/cancel refund
    if (trimmed !== '') {
      const parsed = parseFloat(trimmed.replace(',', '.'));
      if (isNaN(parsed) || parsed < 0) {
        showError('Montant invalide', 'Veuillez saisir un montant positif ou 0 pour annuler.');
        return;
      }
      if (parsed > transaction.amount) {
        showError(
          'Montant trop élevé',
          `Le montant remboursé ne peut pas dépasser le montant total de l'opération (${formatCurrency(transaction.amount, currency)}).`
        );
        return;
      }
      newRefundAmount = Number(parsed.toFixed(2));
    }

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    // Directly update refundedAmount on existing transaction (no separate transaction created)
    await updateTransaction({
      ...transaction,
      refundedAmount: newRefundAmount,
    });

    setIsRefunding(false);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={[
                styles.sheet,
                {
                  backgroundColor: theme.colors.bg.surface,
                  borderColor: theme.colors.border.subtle,
                  borderTopLeftRadius: theme.radii.xl,
                  borderTopRightRadius: theme.radii.xl,
                },
              ]}
            >
              {/* Header */}
              <View style={styles.headerRow}>
                <View style={styles.headerTitleGroup}>
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: theme.colors.bg.surfaceSubtle, borderRadius: theme.radii.full },
                    ]}
                  >
                    {getPillarIcon()}
                  </View>
                  <Text style={[theme.typography.title2, { color: theme.colors.text.primary, marginLeft: 10 }]}>
                    {isRefunding ? "Rembourser l'opération" : isEditing ? "Modifier l'opération" : "Détail de l'opération"}
                  </Text>
                </View>

                <Pressable onPress={onClose} style={styles.closeBtn}>
                  <X size={20} color={theme.colors.text.secondary} />
                </Pressable>
              </View>

              {isRefunding ? (
                /* Refund Mode */
                <View style={styles.content}>
                  <View
                    style={[
                      styles.refundHeaderBox,
                      {
                        backgroundColor: theme.colors.pillar.savingsBg,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        theme.typography.caption,
                        { color: theme.colors.pillar.savings, fontWeight: '600' },
                      ]}
                    >
                      Montant de la dépense
                    </Text>
                    <Text
                      style={[
                        theme.typography.title1,
                        theme.typography.tabularNums,
                        { color: theme.colors.pillar.savings, fontWeight: '700', marginTop: 2 },
                      ]}
                    >
                      {formatCurrency(transaction.amount, currency)}
                    </Text>
                    {Boolean(transaction.refundedAmount && transaction.refundedAmount > 0) && (
                      <Text
                        style={[
                          theme.typography.caption,
                          { color: theme.colors.text.secondary, marginTop: 4 },
                        ]}
                      >
                        Remboursement actuel : {formatCurrency(transaction.refundedAmount || 0, currency)}
                      </Text>
                    )}
                  </View>

                  <Text
                    style={[
                      theme.typography.caption,
                      { color: theme.colors.text.secondary, marginTop: 8, marginBottom: 4 },
                    ]}
                  >
                    Montant à rembourser ({currency})
                  </Text>
                  <TextInput
                    value={refundAmount}
                    onChangeText={setRefundAmount}
                    keyboardType="numeric"
                    autoFocus
                    placeholder="0.00"
                    placeholderTextColor={theme.colors.text.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.colors.bg.surfaceSubtle,
                        borderColor: theme.colors.border.subtle,
                        color: theme.colors.text.primary,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  />

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                    <Pressable
                      onPress={() => {
                        setRefundAmount(String(transaction.amount));
                      }}
                      style={[
                        styles.quickMaxBtn,
                        {
                          borderColor: theme.colors.border.subtle,
                          borderRadius: theme.radii.full,
                          backgroundColor: theme.colors.bg.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text style={[theme.typography.caption, { color: theme.colors.pillar.savings, fontWeight: '600' }]}>
                        Rembourser la totalité ({formatCurrency(transaction.amount, currency)})
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        const half = Number((transaction.amount / 2).toFixed(2));
                        setRefundAmount(String(half));
                      }}
                      style={[
                        styles.quickMaxBtn,
                        {
                          borderColor: theme.colors.border.subtle,
                          borderRadius: theme.radii.full,
                          backgroundColor: theme.colors.bg.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text style={[theme.typography.caption, { color: theme.colors.pillar.savings, fontWeight: '600' }]}>
                        Rembourser la moitié ({formatCurrency(Number((transaction.amount / 2).toFixed(2)), currency)})
                      </Text>
                    </Pressable>

                    {(Boolean(transaction.refundedAmount && transaction.refundedAmount > 0) || (refundAmount !== '' && refundAmount !== '0')) && (
                      <Pressable
                        onPress={() => {
                          setRefundAmount('0');
                        }}
                        style={[
                          styles.quickMaxBtn,
                          {
                            borderColor: theme.colors.border.subtle,
                            borderRadius: theme.radii.full,
                            backgroundColor: theme.colors.bg.surfaceSubtle,
                          },
                        ]}
                      >
                        <Text style={[theme.typography.caption, { color: theme.colors.status.overrun, fontWeight: '600' }]}>
                          Annuler le remboursement (0 €)
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  <View style={[styles.actionsRow, { marginTop: 16 }]}>
                    <Pressable
                      onPress={() => setIsRefunding(false)}
                      style={[
                        styles.actionButton,
                        { backgroundColor: theme.colors.bg.surfaceSubtle, borderRadius: theme.radii.md },
                      ]}
                    >
                      <Text style={[theme.typography.body, { color: theme.colors.text.secondary }]}>
                        Annuler
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={handleConfirmRefund}
                      style={[
                        styles.actionButton,
                        { backgroundColor: theme.colors.pillar.savings, borderRadius: theme.radii.md },
                      ]}
                    >
                      <RotateCcw size={16} color="#FFFFFF" />
                      <Text style={[theme.typography.body, { color: '#FFF', fontWeight: '700', marginLeft: 6 }]}>
                        Valider
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : !isEditing ? (
                /* View Mode */
                <View style={styles.content}>
                  <View style={styles.detailRow}>
                    <Text style={[theme.typography.caption, { color: theme.colors.text.secondary }]}>Titre</Text>
                    <Text style={[theme.typography.bodyLarge, { color: theme.colors.text.primary, fontWeight: '600' }]}>
                      {transaction.title}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={[theme.typography.caption, { color: theme.colors.text.secondary }]}>Montant</Text>
                    <Text
                      style={[
                        theme.typography.title1,
                        theme.typography.tabularNums,
                        {
                          color: isIncome
                            ? theme.colors.status.income
                            : isRefund
                            ? theme.colors.pillar.savings
                            : theme.colors.text.primary,
                        },
                      ]}
                    >
                      {isIncome || isRefund ? '+' : '-'}
                      {formatCurrency(transaction.amount, currency)}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={[theme.typography.caption, { color: theme.colors.text.secondary }]}>Type / Pilier</Text>
                    <Text style={[theme.typography.body, { color: getPillarColor(), fontWeight: '600' }]}>
                      {isIncome
                        ? 'Revenu'
                        : isRefund
                        ? `Remboursement (${PILLAR_NAMES[transaction.pillarId || 'wants']})`
                        : transaction.pillarId === 'needs'
                        ? 'Besoins'
                        : transaction.pillarId === 'wants'
                        ? 'Envies'
                        : 'Épargne'}
                    </Text>
                  </View>

                  {/* If expense has a refund applied */}
                  {transaction.type === 'expense' && Boolean(transaction.refundedAmount && transaction.refundedAmount > 0) && (
                    <>
                      <View style={styles.detailRow}>
                        <Text style={[theme.typography.caption, { color: theme.colors.text.secondary }]}>Montant remboursé</Text>
                        <Text style={[theme.typography.body, { color: theme.colors.pillar.savings, fontWeight: '700' }]}>
                          +{formatCurrency(transaction.refundedAmount || 0, currency)}
                        </Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={[theme.typography.caption, { color: theme.colors.text.secondary }]}>Reste à votre charge</Text>
                        <Text style={[theme.typography.bodyLarge, { color: theme.colors.text.primary, fontWeight: '700' }]}>
                          {formatCurrency(Math.max(0, transaction.amount - (transaction.refundedAmount || 0)), currency)}
                        </Text>
                      </View>
                    </>
                  )}

                  <View style={styles.detailRow}>
                    <Text style={[theme.typography.caption, { color: theme.colors.text.secondary }]}>Catégorie</Text>
                    <Text style={[theme.typography.body, { color: theme.colors.text.primary, fontWeight: '600' }]}>
                      {transaction.category || (transaction.pillarId ? PILLAR_NAMES[transaction.pillarId] : 'Général')}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={[theme.typography.caption, { color: theme.colors.text.secondary }]}>Date</Text>
                    <Text style={[theme.typography.body, { color: theme.colors.text.primary }]}>
                      {new Date(transaction.date).toLocaleString('fr-FR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>

                  <View style={styles.actionsRow}>
                    <Pressable
                      onPress={() => setIsEditing(true)}
                      style={[
                        styles.actionButton,
                        { backgroundColor: theme.colors.bg.surfaceSubtle, borderRadius: theme.radii.md },
                      ]}
                    >
                      <Edit3 size={16} color={theme.colors.text.primary} />
                      <Text style={[theme.typography.body, { color: theme.colors.text.primary, fontWeight: '600', marginLeft: 6 }]}>
                        Modifier
                      </Text>
                    </Pressable>

                    {transaction.type === 'expense' && (
                      <Pressable
                        onPress={() => {
                          const initialRefund =
                            transaction.refundedAmount && transaction.refundedAmount > 0
                              ? transaction.refundedAmount
                              : transaction.amount;
                          setRefundAmount(String(initialRefund));
                          setIsRefunding(true);
                        }}
                        style={[
                          styles.actionButton,
                          { backgroundColor: theme.colors.pillar.savingsBg, borderRadius: theme.radii.md },
                        ]}
                      >
                        <RotateCcw size={16} color={theme.colors.pillar.savings} />
                        <Text style={[theme.typography.body, { color: theme.colors.pillar.savings, fontWeight: '600', marginLeft: 6 }]}>
                          Remboursement
                        </Text>
                      </Pressable>
                    )}

                    <Pressable
                      onPress={handleDelete}
                      style={[
                        styles.actionButton,
                        { backgroundColor: theme.colors.status.overrunBg, borderRadius: theme.radii.md },
                      ]}
                    >
                      <Trash2 size={16} color={theme.colors.status.overrun} />
                      <Text style={[theme.typography.body, { color: theme.colors.status.overrun, fontWeight: '600', marginLeft: 6 }]}>
                        Supprimer
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                /* Edit Mode */
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.content}
                >
                  <Text style={[theme.typography.caption, { color: theme.colors.text.secondary, marginBottom: 4 }]}>
                    Titre
                  </Text>
                  <TextInput
                    value={editTitle}
                    onChangeText={setEditTitle}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.colors.bg.surfaceSubtle,
                        borderColor: theme.colors.border.subtle,
                        color: theme.colors.text.primary,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  />

                  <Text style={[theme.typography.caption, { color: theme.colors.text.secondary, marginTop: 12, marginBottom: 4 }]}>
                    Montant ({currency})
                  </Text>
                  <TextInput
                    value={editAmount}
                    onChangeText={setEditAmount}
                    keyboardType="numeric"
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.colors.bg.surfaceSubtle,
                        borderColor: theme.colors.border.subtle,
                        color: theme.colors.text.primary,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  />

                  <Text style={[theme.typography.caption, { color: theme.colors.text.secondary, marginTop: 12, marginBottom: 6 }]}>
                    Date (JJ/MM/AAAA)
                  </Text>
                  <View style={styles.editDateRow}>
                    <View style={styles.editDateQuickChips}>
                      {(() => {
                        const nowD = new Date();
                        const yestD = new Date();
                        yestD.setDate(yestD.getDate() - 1);
                        const isTodayEdit = editDateInput === formatDateFrInput(nowD);
                        const isYestEdit = editDateInput === formatDateFrInput(yestD);
                        return (
                          <>
                            <Pressable
                              onPress={() => {
                                applyEditDate(nowD);
                                try {
                                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                } catch {}
                              }}
                              style={[
                                styles.dateChip,
                                {
                                  backgroundColor: isTodayEdit
                                    ? theme.colors.pillar.savings
                                    : theme.colors.bg.surfaceSubtle,
                                  borderColor: isTodayEdit
                                    ? theme.colors.pillar.savings
                                    : theme.colors.border.subtle,
                                  borderRadius: theme.radii.full,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  theme.typography.caption,
                                  {
                                    color: isTodayEdit ? '#FFFFFF' : theme.colors.text.secondary,
                                    fontWeight: isTodayEdit ? '700' : '500',
                                    fontSize: 11,
                                  },
                                ]}
                              >
                                Aujourd'hui
                              </Text>
                            </Pressable>

                            <Pressable
                              onPress={() => {
                                applyEditDate(yestD);
                                try {
                                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                } catch {}
                              }}
                              style={[
                                styles.dateChip,
                                {
                                  backgroundColor: isYestEdit
                                    ? theme.colors.pillar.savings
                                    : theme.colors.bg.surfaceSubtle,
                                  borderColor: isYestEdit
                                    ? theme.colors.pillar.savings
                                    : theme.colors.border.subtle,
                                  borderRadius: theme.radii.full,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  theme.typography.caption,
                                  {
                                    color: isYestEdit ? '#FFFFFF' : theme.colors.text.secondary,
                                    fontWeight: isYestEdit ? '700' : '500',
                                    fontSize: 11,
                                  },
                                ]}
                              >
                                Hier
                              </Text>
                            </Pressable>
                          </>
                        );
                      })()}
                    </View>

                    <View
                      style={[
                        styles.dateStepper,
                        {
                          backgroundColor: theme.colors.bg.surfaceSubtle,
                          borderColor:
                            parseDateFrInput(editDateInput) === null && editDateInput.length > 0
                              ? theme.colors.status.overrun
                              : theme.colors.border.subtle,
                          borderRadius: theme.radii.md,
                        },
                      ]}
                    >
                      <Pressable
                        onPress={() => {
                          const prev = new Date(editDate);
                          prev.setDate(prev.getDate() - 1);
                          applyEditDate(prev);
                          try {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          } catch {}
                        }}
                        hitSlop={8}
                        style={styles.dateStepperArrow}
                        accessibilityLabel="Jour précédent"
                      >
                        <ChevronLeft size={16} color={theme.colors.text.primary} />
                      </Pressable>

                      <View style={styles.dateInputWrap}>
                        <Calendar size={14} color={theme.colors.text.secondary} style={{ marginRight: 6 }} />
                        <TextInput
                          value={editDateInput}
                          onChangeText={handleDateTextChange}
                          keyboardType="number-pad"
                          placeholder="JJ/MM/AAAA"
                          placeholderTextColor={theme.colors.text.muted}
                          maxLength={10}
                          style={[
                            styles.dateTextInput,
                            theme.typography.tabularNums,
                            { color: theme.colors.text.primary },
                          ]}
                        />
                      </View>

                      <Pressable
                        onPress={() => {
                          const next = new Date(editDate);
                          next.setDate(next.getDate() + 1);
                          applyEditDate(next);
                          try {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          } catch {}
                        }}
                        hitSlop={8}
                        style={styles.dateStepperArrow}
                        accessibilityLabel="Jour suivant"
                      >
                        <ChevronRight size={16} color={theme.colors.text.primary} />
                      </Pressable>
                    </View>
                  </View>

                  {!isIncome && (
                    <>
                      <Text style={[theme.typography.caption, { color: theme.colors.text.secondary, marginTop: 12, marginBottom: 6 }]}>
                        Pilier
                      </Text>
                      <View style={styles.pillarPickerRow}>
                        <Pressable
                          onPress={() => setEditPillar('needs')}
                          style={[
                            styles.pillarOption,
                            {
                              backgroundColor:
                                editPillar === 'needs' ? theme.colors.pillar.needs : theme.colors.bg.surfaceSubtle,
                              borderRadius: theme.radii.sm,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              theme.typography.caption,
                              { color: editPillar === 'needs' ? '#FFF' : theme.colors.text.secondary, fontWeight: '700' },
                            ]}
                          >
                            Besoins
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => setEditPillar('wants')}
                          style={[
                            styles.pillarOption,
                            {
                              backgroundColor:
                                editPillar === 'wants' ? theme.colors.pillar.wants : theme.colors.bg.surfaceSubtle,
                              borderRadius: theme.radii.sm,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              theme.typography.caption,
                              { color: editPillar === 'wants' ? '#FFF' : theme.colors.text.secondary, fontWeight: '700' },
                            ]}
                          >
                            Envies
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => setEditPillar('savings')}
                          style={[
                            styles.pillarOption,
                            {
                              backgroundColor:
                                editPillar === 'savings' ? theme.colors.pillar.savings : theme.colors.bg.surfaceSubtle,
                              borderRadius: theme.radii.sm,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              theme.typography.caption,
                              { color: editPillar === 'savings' ? '#FFF' : theme.colors.text.secondary, fontWeight: '700' },
                            ]}
                          >
                            Épargne
                          </Text>
                        </Pressable>
                      </View>
                    </>
                  )}

                  <Text style={[theme.typography.caption, { color: theme.colors.text.secondary, marginTop: 12, marginBottom: 6 }]}>
                    Catégorie
                  </Text>
                  <View style={styles.categorySection}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.categoryScrollContent}
                      keyboardShouldPersistTaps="handled"
                    >
                      {allDisplayCategories.map((cat) => {
                        const isSelected = editCategory === cat;
                        return (
                          <Pressable
                            key={cat}
                            onPress={() => setEditCategory(isSelected ? '' : cat)}
                            style={[
                              styles.categoryChip,
                              {
                                backgroundColor: isSelected
                                  ? theme.colors.pillar.savings
                                  : theme.colors.bg.surfaceSubtle,
                                borderColor: isSelected
                                  ? theme.colors.pillar.savings
                                  : theme.colors.border.subtle,
                                borderRadius: theme.radii.full,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                theme.typography.caption,
                                {
                                  color: isSelected ? '#FFFFFF' : theme.colors.text.secondary,
                                  fontWeight: isSelected ? '700' : '500',
                                },
                              ]}
                            >
                              {cat}
                            </Text>
                          </Pressable>
                        );
                      })}

                      {/* Add custom category chip */}
                      {isAddingCategory ? (
                        <View style={styles.inlineAddCat}>
                          <TextInput
                            value={newCategoryName}
                            onChangeText={setNewCategoryName}
                            placeholder="Nom..."
                            placeholderTextColor={theme.colors.text.muted}
                            autoFocus
                            style={[
                              styles.inlineAddCatInput,
                              {
                                color: theme.colors.text.primary,
                                borderColor: theme.colors.border.subtle,
                                borderRadius: theme.radii.full,
                                backgroundColor: theme.colors.bg.surfaceSubtle,
                              },
                            ]}
                          />
                          <Pressable
                            onPress={async () => {
                              const trimmed = newCategoryName.trim();
                              if (trimmed) {
                                await addCategory(trimmed);
                                setEditCategory(trimmed);
                              }
                              setNewCategoryName('');
                              setIsAddingCategory(false);
                            }}
                            style={[
                              styles.inlineAddCatBtn,
                              {
                                backgroundColor: theme.colors.pillar.savings,
                                borderRadius: theme.radii.full,
                              },
                            ]}
                          >
                            <Plus size={14} color="#FFFFFF" />
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              setNewCategoryName('');
                              setIsAddingCategory(false);
                            }}
                            style={[
                              styles.inlineAddCatCancelBtn,
                              {
                                backgroundColor: theme.colors.bg.surfaceSubtle,
                                borderRadius: theme.radii.full,
                              },
                            ]}
                          >
                            <X size={14} color={theme.colors.text.muted} />
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => setIsAddingCategory(true)}
                          style={[
                            styles.categoryChip,
                            {
                              backgroundColor: theme.colors.bg.surfaceSubtle,
                              borderColor: theme.colors.border.subtle,
                              borderRadius: theme.radii.full,
                              flexDirection: 'row',
                              alignItems: 'center',
                            },
                          ]}
                        >
                          <Plus size={12} color={theme.colors.text.secondary} style={{ marginRight: 4 }} />
                          <Text
                            style={[
                              theme.typography.caption,
                              { color: theme.colors.text.secondary, fontWeight: '600' },
                            ]}
                          >
                            {allDisplayCategories.length === 0 ? 'Ajouter une catégorie' : 'Ajouter'}
                          </Text>
                        </Pressable>
                      )}
                    </ScrollView>
                  </View>

                  <View style={[styles.actionsRow, { marginTop: 20 }]}>
                    <Pressable
                      onPress={() => setIsEditing(false)}
                      style={[
                        styles.actionButton,
                        { backgroundColor: theme.colors.bg.surfaceSubtle, borderRadius: theme.radii.md },
                      ]}
                    >
                      <Text style={[theme.typography.body, { color: theme.colors.text.secondary }]}>Annuler</Text>
                    </Pressable>

                    <Pressable
                      onPress={handleSaveEdit}
                      style={[
                        styles.actionButton,
                        { backgroundColor: theme.colors.pillar.savings, borderRadius: theme.radii.md },
                      ]}
                    >
                      <Text style={[theme.typography.body, { color: '#FFF', fontWeight: '700' }]}>Enregistrer</Text>
                    </Pressable>
                  </View>
                </ScrollView>
              )}
            </KeyboardAvoidingView>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    padding: 20,
    borderTopWidth: 1,
    maxHeight: '90%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    padding: 6,
  },
  content: {
    gap: 12,
  },
  detailRow: {
    paddingVertical: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  pillarPickerRow: {
    flexDirection: 'row',
    gap: 8,
  },
  pillarOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
  },
  categorySection: {
    marginBottom: 6,
    height: 36,
  },
  categoryScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  categoryChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineAddCat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineAddCatInput: {
    height: 28,
    paddingHorizontal: 8,
    paddingVertical: 0,
    fontSize: 11,
    borderWidth: 1,
    minWidth: 80,
  },
  inlineAddCatBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineAddCatCancelBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refundHeaderBox: {
    padding: 14,
    alignItems: 'center',
    marginBottom: 4,
  },
  quickMaxBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    marginTop: 8,
  },
  editDateRow: {
    gap: 8,
  },
  editDateQuickChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateChip: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  dateStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    height: 44,
    paddingHorizontal: 6,
  },
  dateStepperArrow: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  dateTextInput: {
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 4,
    minWidth: 96,
    textAlign: 'center',
  },
});
