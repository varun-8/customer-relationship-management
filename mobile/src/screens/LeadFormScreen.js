import { KeyboardAvoidingView, Platform, ScrollView, View, TouchableOpacity } from 'react-native';
import { FadeSlideIn } from '../ui/motion';
import { FormStepper } from '../components/form/FormStepper';
import { SECTIONS } from '../constants/leadSections';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text } from '../ui/Text';
import { SectionBanner } from '../components/form/SectionBanner';
import { hasValue, SECTION_LOOK } from '../components/form/formSections';
import React from 'react';
import { DynamicFieldRenderer } from '../components/DynamicFieldRenderer';
import { LinkButton } from '../ui/IconButton';
import { Button } from '../ui/Button';
import { StyleSheet } from 'react-native';

export function LeadFormScreen({ activeFields, currentSectionIndex, editingCustomerId, errors, existingCustomerAlert, formData, formSection, handleCreateCustomer, handleFieldChange, insets, setFormData, setFormSection, setShowReferrerAdd, stepDirectionRef, submitting, toast, validateCurrentSection }) {
  return (
<KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
        >
          <FadeSlideIn key="screen-form" from="bottom" style={styles.formScreen}>
            <FormStepper
              steps={SECTIONS}
              activeIndex={currentSectionIndex}
              errorIds={SECTIONS.filter((sec) => sec.fieldNames.some((n) => Boolean(errors[n]))).map((sec) => sec.id)}
              onSelect={setFormSection}
            />

            {/* Active Section Form Fields */}
            <ScrollView
              key={formSection}
              style={styles.formScrollView}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Section Error Notice */}
              {SECTIONS[currentSectionIndex]?.fieldNames.some((f) => Boolean(errors[f])) && (
                <View style={styles.formSectionErrorBanner}>
                  <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
                  <Text style={styles.formSectionErrorBannerText}>
                    Please fill in the required fields highlighted in red below.
                  </Text>
                </View>
              )}

              {/* Real-time Existing Customer Auto-Detection Banner */}
              {existingCustomerAlert && (
                <View style={styles.existingCustomerBanner}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.existingCustomerBannerTitle}>
                        Existing Customer Detected
                      </Text>
                      <Text style={styles.existingCustomerBannerSubtitle} numberOfLines={1}>
                        {existingCustomerAlert.customerName} (#{existingCustomerAlert.customerId}) • {existingCustomerAlert.customerType}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.autoFillProfileBtn}
                    onPress={() => {
                      setFormData((prev) => ({
                        ...prev,
                        customerName: existingCustomerAlert.customerName || prev.customerName,
                        customerType: existingCustomerAlert.customerType || prev.customerType,
                        location: existingCustomerAlert.location || prev.location,
                        leadSource: 'Existing Customer',
                        salesperson: existingCustomerAlert.salesperson || prev.salesperson,
                        isRepeatCustomer: true,
                      }));
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.autoFillProfileBtnText}>Auto-fill Profile</Text>
                  </TouchableOpacity>
                </View>
              )}

              <FadeSlideIn from={stepDirectionRef.current} duration={220}>
              {(() => {
                const counted = activeFields.filter(
                  (f) => SECTIONS[currentSectionIndex]?.fieldNames.includes(f.name) && !f.readOnly && f.type !== 'auto_number' && !(f.name === 'orderValue' && formData.status !== 'Order Confirmed')
                );
                return (
                  <SectionBanner
                    sectionId={formSection}
                    stepNumber={currentSectionIndex + 1}
                    stepCount={SECTIONS.length}
                    filled={counted.filter((f) => hasValue(formData[f.name])).length}
                    total={counted.length}
                  />
                );
              })()}

              {/* Dynamic Field Inputs for this Section */}
              <View style={styles.inputsCard}>
                {(() => {
                  const currentSec = SECTIONS.find((s) => s.id === formSection);
                  const allMappedFieldNames = SECTIONS.flatMap((s) => s.fieldNames);
                  let sectionFields = activeFields.filter((f) => currentSec?.fieldNames.includes(f.name));

                  // Append any dynamically added custom fields on the final section so they are never missed
                  if (currentSec?.id === 'followup') {
                    const unmappedFields = activeFields.filter((f) => !allMappedFieldNames.includes(f.name));
                    sectionFields = [...sectionFields, ...unmappedFields];
                  }

                  // Only show orderValue if status is Order Confirmed
                  sectionFields = sectionFields.filter((f) => {
                    if (f.name === 'orderValue' && formData.status !== 'Order Confirmed') {
                      return false;
                    }
                    return true;
                  });

                  return sectionFields.map((field) => (
                    <React.Fragment key={field.id || field.name}>
                      <DynamicFieldRenderer
                        field={field}
                        value={formData[field.name]}
                        error={errors[field.name]}
                        onChange={(val) => handleFieldChange(field.name, val)}
                        accent={SECTION_LOOK[formSection]?.accent}
                      />
                      {field.name === 'referrer' ? (
                        <View style={{ alignItems: 'flex-start', marginTop: -6, marginBottom: 10, paddingHorizontal: 4 }}>
                          <LinkButton title="New referrer" icon="add-circle-outline" iconRight={null} onPress={() => setShowReferrerAdd(true)} />
                        </View>
                      ) : null}
                    </React.Fragment>
                  ));
                })()}
              </View>
              </FadeSlideIn>

              <View style={{ height: 16 }} />
            </ScrollView>

            <View style={[styles.formFooter, { paddingBottom: Math.max(10, insets.bottom) }]}>
              <View style={styles.formNavButtonsRow}>
                {currentSectionIndex > 0 ? (
                  <Button
                    title="Previous"
                    icon="arrow-back"
                    variant="outline"
                    tone="neutral"
                    style={{ flex: 1 }}
                    onPress={() => setFormSection(SECTIONS[currentSectionIndex - 1].id)}
                  />
                ) : null}

                {currentSectionIndex < SECTIONS.length - 1 ? (
                  <Button
                    title="Next"
                    iconRight="arrow-forward"
                    style={{ flex: 1.4 }}
                    onPress={() => {
                      if (!validateCurrentSection(formSection)) {
                        toast.warning('Please complete the highlighted fields to continue.');
                        return;
                      }
                      setFormSection(SECTIONS[currentSectionIndex + 1].id);
                    }}
                  />
                ) : (
                  <Button
                    title={editingCustomerId ? 'Save Changes' : 'Save Customer'}
                    icon="checkmark-circle"
                    tone="success"
                    style={{ flex: 1.4 }}
                    loading={submitting}
                    onPress={handleCreateCustomer}
                  />
                )}
              </View>
            </View>
          </FadeSlideIn>
        </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  formScreen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  formFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  // Existing Customer Auto-Detection Banner (Mobile Form)
  existingCustomerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  existingCustomerBannerTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#B45309',
  },
  existingCustomerBannerSubtitle: {
    fontSize: 11,
    color: '#B45309',
    marginTop: 2,
    fontWeight: '600',
  },
  autoFillProfileBtn: {
    backgroundColor: '#B45309',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
  },
  autoFillProfileBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  formSectionErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  formSectionErrorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
    lineHeight: 16,
  },
  formScrollView: {
    flex: 1,
    padding: 0,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  inputsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
    paddingBottom: 2,
  },
  formNavButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
