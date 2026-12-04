/**
 * Attach a document or photo to a property (Pro). Files go to private
 * storage; see src/features/documents/files.ts.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { ProGate } from '@/components/common/ProGate';
import { NotFoundView } from '@/components/common/StateViews';
import { DateField, isIsoDate } from '@/components/forms/DateField';
import { Button, Card, ListRow, Screen, Section, SelectField, Text, TextField } from '@/components/ui';
import { useAddDocument, useProperty } from '@/data/hooks';
import type { DocumentKind } from '@/domain/types';
import { FileTooLargeError, pickDocumentFile, pickPhoto, removeFiles, storeFile, type PickedFile } from '@/features/documents/files';
import { usePlan } from '@/features/subscription/usePlan';
import { useTranslation } from '@/i18n';
import { reportError } from '@/lib/monitoring';
import { useTheme } from '@/theme/ThemeProvider';

const KINDS: readonly DocumentKind[] = ['title_deed', 'contract', 'lease', 'insurance', 'tax', 'invoice', 'photo', 'other'];

export default function DocumentScreen() {
  const params = useLocalSearchParams<{ propertyId: string; photo?: string }>();
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const { isPro } = usePlan();
  const property = useProperty(params.propertyId);
  const add = useAddDocument();
  const isPhoto = params.photo === '1';
  const [file, setFile] = useState<PickedFile | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DocumentKind>(isPhoto ? 'photo' : 'contract');
  const [expiresOn, setExpiresOn] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [dateError, setDateError] = useState<string>();

  if (!property.isLoading && !property.data) return <NotFoundView />;
  if (!isPro) {
    return (
      <Screen underHeader>
        <ProGate feature="documents" message={t('property.documentsLocked')} />
      </Screen>
    );
  }

  const choose = async () => {
    try {
      const picked = isPhoto ? await pickPhoto() : await pickDocumentFile();
      if (!picked) return;
      setFile(picked);
      if (!name) setName(picked.name.replace(/\.[^.]+$/, ''));
    } catch (e) {
      reportError(e);
      Alert.alert(t('common.errorTitle'), t('common.errorBody'));
    }
  };

  const submit = async () => {
    if (!file || !property.data) return;
    if (expiresOn !== undefined && !isIsoDate(expiresOn)) {
      setDateError(t('common.invalidDate'));
      return;
    }
    setDateError(undefined);
    setBusy(true);
    let storagePath: string | undefined;
    try {
      storagePath = await storeFile(file, property.data.id);
      await add.mutateAsync({
        propertyId: property.data.id,
        name: name.trim() || file.name,
        kind,
        storagePath,
        mimeType: file.mimeType,
        sizeBytes: file.size,
        expiresOn,
      });
      router.back();
    } catch (e) {
      if (e instanceof FileTooLargeError) {
        Alert.alert(t('documents.tooLarge'));
      } else {
        reportError(e);
        Alert.alert(t('common.errorTitle'), t('common.errorBody'));
      }
      // Do not leave an uploaded file without a record.
      if (storagePath) {
        const path = storagePath;
        void removeFiles([{ id: '', propertyId: property.data.id, name: '', kind, storagePath: path, createdAt: '' }]).catch(() => undefined);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      underHeader
      footer={
        <Button
          label={busy ? t('documents.uploading') : t('common.save')}
          onPress={() => void submit()}
          loading={busy}
          disabled={!file}
          fullWidth
          testID="document-save"
        />
      }
      testID="document-screen"
    >
      <Section>
        {file ? (
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            <ListRow icon={isPhoto ? 'photo' : 'document'} title={file.name} onPress={() => void choose()} divider={false} />
          </Card>
        ) : (
          <Button
            label={t('documents.pick')}
            variant="secondary"
            icon={isPhoto ? 'photo' : 'document'}
            onPress={() => void choose()}
            fullWidth
            testID="document-pick"
          />
        )}
        <TextField label={t('documents.name')} value={name} onChangeText={setName} />
        {isPhoto ? null : (
          <>
            <SelectField
              label={t('documents.kind')}
              value={kind}
              searchable={false}
              options={KINDS.map((k) => ({ value: k, label: t(`documentKind.${k}`) }))}
              onChange={(v) => setKind(v as DocumentKind)}
            />
            <DateField label={t('documents.expiresOn')} hint={t('documents.expiresHint')} value={expiresOn} onChange={setExpiresOn} error={dateError} />
          </>
        )}
      </Section>
      <Text variant="caption" color="textTertiary">
        {t('documents.tooLarge')}
      </Text>
    </Screen>
  );
}
