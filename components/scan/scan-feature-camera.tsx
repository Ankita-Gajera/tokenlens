import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { AppView } from '@/components/app-view'
import { extractTokenAddress } from '@/lib/parse-scan'

export function ScanFeatureCamera({ target = 'token' }: { target?: 'token' | 'wallet' }) {
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  // The camera fires for every frame that contains a code; act on the first valid one only.
  const handled = useRef(false)
  const lastRejected = useRef<string | null>(null)

  function onBarcodeScanned({ data }: BarcodeScanningResult) {
    if (handled.current) return
    const address = extractTokenAddress(data)
    if (!address) {
      if (lastRejected.current !== data) {
        lastRejected.current = data
        setHint(`This code does not contain a Solana ${target} address.`)
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      }
      return
    }
    handled.current = true
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    router.replace({
      pathname: target === 'wallet' ? '/(tabs)/xray/[address]' : '/(tabs)/scan/[address]',
      params: { address },
    })
  }

  if (!permission) {
    return <AppView style={{ flex: 1 }} />
  }

  if (!permission.granted) {
    return (
      <AppView style={styles.permission}>
        <MaterialIcons name="photo-camera" size={48} color="#8a9299" />
        <AppText type="subtitle" style={{ textAlign: 'center' }}>
          Camera access is needed to scan QR codes
        </AppText>
        <AppText style={{ opacity: 0.7, textAlign: 'center' }}>
          TokenLens only reads QR codes. Nothing is recorded or uploaded.
        </AppText>
        {permission.canAskAgain ? (
          <AppButton variant="filled" onPress={() => void requestPermission()}>
            Allow camera
          </AppButton>
        ) : (
          <AppButton variant="filled" onPress={() => void Linking.openSettings()}>
            Open settings
          </AppButton>
        )}
        <AppButton variant="plain" onPress={() => router.back()}>
          Paste an address instead
        </AppButton>
      </AppView>
    )
  }

  return (
    <View style={styles.root}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={onBarcodeScanned}
      />
      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.topBar}>
          <Pressable accessibilityLabel="Close scanner" onPress={() => router.back()} style={styles.round}>
            <MaterialIcons name="close" size={26} color="white" />
          </Pressable>
          <Pressable
            accessibilityLabel={torch ? 'Turn flashlight off' : 'Turn flashlight on'}
            onPress={() => setTorch((value) => !value)}
            style={styles.round}
          >
            <MaterialIcons name={torch ? 'flash-on' : 'flash-off'} size={24} color="white" />
          </Pressable>
        </View>
        <View style={styles.frame} pointerEvents="none" />
        <View style={styles.caption}>
          <AppText style={styles.captionText}>
            {hint ?? (target === 'wallet' ? 'Point at a wallet QR code' : 'Point at a token QR code')}
          </AppText>
        </View>
      </SafeAreaView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { backgroundColor: 'black', flex: 1 },
  overlay: { alignItems: 'center', flex: 1, justifyContent: 'space-between', padding: 16 },
  topBar: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' },
  round: {
    alignItems: 'center',
    backgroundColor: '#0009',
    borderRadius: 26,
    height: 52,
    justifyContent: 'center',
    width: 52,
  },
  frame: { aspectRatio: 1, borderColor: 'white', borderRadius: 28, borderWidth: 3, width: '72%' },
  caption: { backgroundColor: '#000b', borderRadius: 14, marginBottom: 24, paddingHorizontal: 16, paddingVertical: 10 },
  captionText: { color: 'white', fontSize: 15, textAlign: 'center' },
  permission: { alignItems: 'center', flex: 1, gap: 14, justifyContent: 'center', padding: 28 },
})
