import './polyfill'
// The background watchlist check has to be defined as soon as the JavaScript bundle loads:
// when Android runs it with the app closed, no screen is ever rendered.
import './lib/watch-task'
import 'expo-router/entry'
