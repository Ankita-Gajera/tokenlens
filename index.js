import './polyfill'
import 'expo-router/entry'
// Defines the background watchlist check. It must run while the bundle loads, because when
// Android starts the check with the app closed, no screen is ever rendered.
import './lib/watch-task'
