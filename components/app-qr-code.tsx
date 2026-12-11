import React from 'react'
import QRCode from 'react-qr-code'
import { View, ViewProps } from 'react-native'

export function AppQrCode({ value, style = {}, ...props }: ViewProps & { value: string }) {
  return (
    <View style={{ backgroundColor: 'white', borderRadius: 16, padding: 14 }} {...props}>
      <QRCode value={value} size={200} />
    </View>
  )
}
