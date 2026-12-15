const { withAndroidManifest, withDangerousMod, withMainApplication } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

function withMayaVoiceAssistant(config) {
  const packageName = config.android && config.android.package;
  if (!packageName) throw new Error('MAYA: android.package must be configured.');

  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const app = manifest.application && manifest.application[0];
    if (!app) throw new Error('MAYA: Android application manifest entry not found.');

    const permissions = manifest['uses-permission'] || [];
    ['android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION'].forEach((permission) => {
      if (!permissions.some((item) => item.$?.['android:name'] === permission)) permissions.push({ $: { 'android:name': permission } });
    });
    manifest['uses-permission'] = permissions;

    app.service = app.service || [];
    const addVoiceService = (name, action, withMetadata) => {
      app.service = app.service.filter((item) => item.$?.['android:name'] !== name);
      const service = {
        $: { 'android:name': name, 'android:permission': 'android.permission.BIND_VOICE_INTERACTION', 'android:exported': 'true' },
        'intent-filter': [{ action: [{ $: { 'android:name': action } }] }]
      };
      if (withMetadata) service['meta-data'] = [{ $: { 'android:name': 'android.voice_interaction', 'android:resource': '@xml/maya_voice_interaction' } }];
      app.service.push(service);
    };
    addVoiceService('.MayaVoiceInteractionService', 'android.service.voice.VoiceInteractionService', true);
    addVoiceService('.MayaVoiceInteractionSessionService', 'android.service.voice.VoiceInteractionSessionService', false);

    app.service = app.service.filter((item) => item.$?.['android:name'] !== '.MayaScreenCaptureService');
    app.service.push({ $: { 'android:name': '.MayaScreenCaptureService', 'android:exported': 'false', 'android:foregroundServiceType': 'mediaProjection' } });
    app.service = app.service.filter((item) => item.$?.['android:name'] !== '.MayaAccessibilityService');
    app.service.push({
      $: { 'android:name': '.MayaAccessibilityService', 'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE', 'android:exported': 'true' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.accessibilityservice.AccessibilityService' } }] }],
      'meta-data': [{ $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/maya_accessibility_service' } }]
    });
    app.activity = app.activity || [];
    app.activity = app.activity.filter((item) => item.$?.['android:name'] !== '.MayaScreenCapturePermissionActivity');
    app.activity.push({ $: { 'android:name': '.MayaScreenCapturePermissionActivity', 'android:exported': 'false', 'android:excludeFromRecents': 'true', 'android:theme': '@android:style/Theme.Translucent.NoTitleBar' } });
    return mod;
  });

  config = withMainApplication(config, (mod) => {
    let source = mod.modResults.contents;
    const importLine = 'import ' + packageName + '.MayaScreenCapturePackage';
    if (!source.includes(importLine)) source = source.replace(/^(package [^\n]+\n)/m, '$1\n' + importLine + '\n');
    const marker = /PackageList\(this\)\.packages\.apply\s*\{/;
    if (!marker.test(source)) throw new Error('MAYA: Could not find PackageList(this).packages.apply in MainApplication.kt');
    if (!source.includes('add(MayaScreenCapturePackage())')) source = source.replace(marker, (match) => match + '\n        add(MayaScreenCapturePackage())');
    mod.modResults.contents = source;
    return mod;
  });

  config = withDangerousMod(config, ['android', async (mod) => {
    const packagePath = packageName.split('.').join(path.sep);
    const javaDir = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java', packagePath);
    const resDir = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    fs.mkdirSync(javaDir, { recursive: true });
    fs.mkdirSync(resDir, { recursive: true });

    const files = {
      'MayaAccessibilityService.kt': [
        'package ' + packageName, '',
        'import android.accessibilityservice.AccessibilityService',
        'import android.view.accessibility.AccessibilityEvent',
        'import android.content.Context',
        'import android.content.ComponentName',
        'import android.provider.Settings',
        'import android.text.TextUtils', '',
        'class MayaAccessibilityService : AccessibilityService() {',
        '  companion object {',
        '    @Volatile private var active: MayaAccessibilityService? = null',
        '    fun isEnabled(context: Context): Boolean {',
        '      val expected = ComponentName(context, MayaAccessibilityService::class.java).flattenToString()',
        '      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false',
        '      val splitter = TextUtils.SimpleStringSplitter(\':\'); splitter.setString(enabled)',
        '      while (splitter.hasNext()) if (splitter.next().equals(expected, ignoreCase = true)) return true',
        '      return false',
        '    }',
        '    fun perform(context: Context, action: Int): Boolean {',
        '      if (!isEnabled(context)) return false',
        '      return active?.performGlobalAction(action) ?: false',
        '    }',
        '  }',
        '  override fun onServiceConnected() { super.onServiceConnected(); active = this }',
        '  override fun onAccessibilityEvent(event: AccessibilityEvent?) { /* Intentionally do not inspect screen content. */ }',
        '  override fun onInterrupt() {}',
        '  override fun onDestroy() { if (active === this) active = null; super.onDestroy() }',
        '}'
      ].join('\n'),
      'MayaVoiceInteractionService.kt': [
        'package ' + packageName, '', 'import android.service.voice.VoiceInteractionService', '',
        'class MayaVoiceInteractionService : VoiceInteractionService()'
      ].join('\n'),
      'MayaVoiceInteractionSessionService.kt': [
        'package ' + packageName, '', 'import android.service.voice.VoiceInteractionSession',
        'import android.service.voice.VoiceInteractionSessionService', 'import android.content.Intent', 'import android.os.Bundle', '',
        'class MayaVoiceInteractionSessionService : VoiceInteractionSessionService() {',
        '  override fun onNewSession(args: Bundle): VoiceInteractionSession = MayaVoiceInteractionSession(this)', '}',
        'class MayaVoiceInteractionSession(private val hostContext: android.content.Context) : VoiceInteractionSession(hostContext) {',
        '  override fun onShow(args: Bundle?, showFlags: Int) {', '    super.onShow(args, showFlags)',
        '    val intent = Intent(hostContext, MainActivity::class.java).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP) }',
        '    startVoiceActivity(intent)', '    hide()', '  }', '}'
      ].join('\n'),
      'MayaScreenCaptureContract.kt': [
        'package ' + packageName, '', 'object MayaScreenCaptureContract {',
        '  const val ACTION_FRAME = "' + packageName + '.MAYA_SCREEN_FRAME"',
        '  const val ACTION_STARTED = "' + packageName + '.MAYA_SCREEN_STARTED"',
        '  const val ACTION_STOPPED = "' + packageName + '.MAYA_SCREEN_STOPPED"',
        '  const val ACTION_DENIED = "' + packageName + '.MAYA_SCREEN_DENIED"',
        '  const val ACTION_STOP = "' + packageName + '.MAYA_SCREEN_STOP"',
        '  const val EXTRA_BASE64 = "base64"', '}'
      ].join('\n'),
      'MayaScreenCapturePermissionActivity.kt': [
        'package ' + packageName, '', 'import android.app.Activity', 'import android.content.Context',
        'import android.content.Intent', 'import android.media.projection.MediaProjectionManager',
        'import android.os.Build', 'import android.os.Bundle', '',
        'class MayaScreenCapturePermissionActivity : Activity() {',
        '  companion object { private const val REQUEST_CAPTURE = 7814 }',
        '  override fun onCreate(savedInstanceState: Bundle?) {', '    super.onCreate(savedInstanceState)',
        '    val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager',
        '    startActivityForResult(manager.createScreenCaptureIntent(), REQUEST_CAPTURE)', '  }',
        '  @Deprecated("Deprecated in Android API; retained for Android 10 compatibility")',
        '  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {',
        '    super.onActivityResult(requestCode, resultCode, data)',
        '    if (requestCode == REQUEST_CAPTURE && resultCode == RESULT_OK && data != null) {',
        '      val serviceIntent = Intent(this, MayaScreenCaptureService::class.java).apply { putExtra("resultCode", resultCode); putExtra("resultData", data) }',
        '      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(serviceIntent) else startService(serviceIntent)',
        '    } else sendBroadcast(Intent(MayaScreenCaptureContract.ACTION_DENIED).setPackage(packageName))',
        '    finish()', '  }', '}'
      ].join('\n'),
      'MayaScreenCaptureService.kt': [
        'package ' + packageName, '', 'import android.app.Activity', 'import android.app.Notification',
        'import android.app.NotificationChannel', 'import android.app.NotificationManager', 'import android.app.PendingIntent',
        'import android.app.Service', 'import android.content.Context', 'import android.content.Intent',
        'import android.graphics.Bitmap', 'import android.graphics.PixelFormat', 'import android.hardware.display.DisplayManager',
        'import android.hardware.display.VirtualDisplay', 'import android.media.Image', 'import android.media.ImageReader',
        'import android.media.projection.MediaProjection', 'import android.media.projection.MediaProjectionManager',
        'import android.os.Build', 'import android.os.Handler', 'import android.os.HandlerThread', 'import android.os.IBinder',
        'import android.util.Base64', 'import android.util.DisplayMetrics', 'import java.io.ByteArrayOutputStream', '',
        'class MayaScreenCaptureService : Service() {',
        '  companion object { private const val CHANNEL_ID = "maya-screen-sharing"; private const val NOTIFICATION_ID = 7815 }',
        '  private var projection: MediaProjection? = null',
        '  private var projectionCallback: MediaProjection.Callback? = null',
        '  private var reader: ImageReader? = null',
        '  private var display: VirtualDisplay? = null',
        '  private var worker: HandlerThread? = null',
        '  private var handler: Handler? = null',
        '  private val captureTask = object : Runnable { override fun run() { captureFrame(); handler?.postDelayed(this, 2500) } }',
        '  override fun onBind(intent: Intent?): IBinder? = null',
        '  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {',
        '    if (intent?.action == MayaScreenCaptureContract.ACTION_STOP) { stopSelf(); return START_NOT_STICKY }',
        '    val resultCode = intent?.getIntExtra("resultCode", Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED',
        '    @Suppress("DEPRECATION")',
        '    val resultData = if (Build.VERSION.SDK_INT >= 33) intent?.getParcelableExtra("resultData", Intent::class.java) else intent?.getParcelableExtra<Intent>("resultData")',
        '    if (resultCode != Activity.RESULT_OK || resultData == null) { stopSelf(); return START_NOT_STICKY }',
        '    createNotificationChannel(); startForeground(NOTIFICATION_ID, buildNotification())',
        '    try { startProjection(resultCode, resultData) } catch (error: Exception) { stopSelf() }',
        '    return START_NOT_STICKY', '  }',
        '  private fun createNotificationChannel() {',
        '    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {',
        '      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager',
        '      manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, "MAYA screen sharing", NotificationManager.IMPORTANCE_LOW))',
        '    }', '  }',
        '  private fun buildNotification(): Notification {',
        '    val openApp = PendingIntent.getActivity(this, 7815, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)',
        '    val stopIntent = PendingIntent.getService(this, 7816, Intent(this, MayaScreenCaptureService::class.java).setAction(MayaScreenCaptureContract.ACTION_STOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)',
        '    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL_ID) else Notification.Builder(this)',
        '    return builder.setSmallIcon(android.R.drawable.ic_menu_view).setContentTitle("MAYA screen sharing is active")',
        '      .setContentText("Your screen is being shared. Use Stop sharing to end capture.")',
        '      .setContentIntent(openApp).setOngoing(true).addAction(android.R.drawable.ic_media_pause, "Stop sharing", stopIntent).build()', '  }',
        '  private fun startProjection(resultCode: Int, resultData: Intent) {',
        '    val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager',
        '    projection = manager.getMediaProjection(resultCode, resultData)',
        '    val metrics: DisplayMetrics = resources.displayMetrics',
        '    val sourceWidth = metrics.widthPixels.coerceAtLeast(1); val sourceHeight = metrics.heightPixels.coerceAtLeast(1)',
        '    val captureWidth = sourceWidth.coerceAtMost(720)',
        '    val captureHeight = (sourceHeight * captureWidth.toFloat() / sourceWidth).toInt().coerceAtLeast(1)',
        '    worker = HandlerThread("MayaScreenCapture").also { it.start() }; handler = Handler(worker!!.looper)',
        '    reader = ImageReader.newInstance(captureWidth, captureHeight, PixelFormat.RGBA_8888, 2)',
        '    projectionCallback = object : MediaProjection.Callback() { override fun onStop() { stopSelf() } }',
        '    projection?.registerCallback(projectionCallback!!, handler)',
        '    display = projection?.createVirtualDisplay("MAYA Screen Sharing", captureWidth, captureHeight, metrics.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader?.surface, null, handler)',
        '    if (display == null) throw IllegalStateException("Could not create screen capture display")',
        '    sendBroadcast(Intent(MayaScreenCaptureContract.ACTION_STARTED).setPackage(packageName)); handler?.post(captureTask)',
        '  }',
        '  private fun captureFrame() {',
        '    val image: Image = reader?.acquireLatestImage() ?: return',
        '    try {',
        '      val plane = image.planes[0]; val pixelStride = plane.pixelStride',
        '      val rowPadding = plane.rowStride - pixelStride * image.width',
        '      val paddedWidth = image.width + rowPadding / pixelStride',
        '      val padded = Bitmap.createBitmap(paddedWidth, image.height, Bitmap.Config.ARGB_8888)',
        '      padded.copyPixelsFromBuffer(plane.buffer)',
        '      val bitmap = Bitmap.createBitmap(padded, 0, 0, image.width, image.height)',
        '      if (bitmap !== padded) padded.recycle()',
        '      val output = ByteArrayOutputStream(); bitmap.compress(Bitmap.CompressFormat.JPEG, 38, output); bitmap.recycle()',
        '      val encoded = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP); output.close()',
        '      sendBroadcast(Intent(MayaScreenCaptureContract.ACTION_FRAME).setPackage(packageName).putExtra(MayaScreenCaptureContract.EXTRA_BASE64, encoded))',
        '    } catch (error: Exception) {',
        '      // A frame may be unavailable during orientation changes; the next frame is retried.',
        '    } finally { image.close() }',
        '  }',
        '  override fun onDestroy() {',
        '    handler?.removeCallbacks(captureTask); display?.release(); display = null; reader?.close(); reader = null',
        '    projectionCallback?.let { callback -> projection?.unregisterCallback(callback) }; projection?.stop(); projection = null',
        '    worker?.quitSafely(); worker = null; handler = null',
        '    sendBroadcast(Intent(MayaScreenCaptureContract.ACTION_STOPPED).setPackage(packageName)); super.onDestroy()',
        '  }', '}'
      ].join('\n'),
      'MayaScreenCaptureModule.kt': [
        'package ' + packageName, '', 'import android.content.BroadcastReceiver', 'import android.content.Context',
        'import android.content.Intent', 'import android.content.IntentFilter', 'import android.os.Build', 'import android.net.Uri',
        'import android.provider.AlarmClock', 'import android.provider.Settings',
        'import com.facebook.react.ReactPackage', 'import com.facebook.react.bridge.Arguments',
        'import com.facebook.react.bridge.NativeModule', 'import com.facebook.react.bridge.Promise',
        'import com.facebook.react.bridge.ReactApplicationContext', 'import com.facebook.react.bridge.ReactContextBaseJavaModule',
        'import com.facebook.react.bridge.ReactMethod', 'import com.facebook.react.bridge.WritableMap',
        'import com.facebook.react.uimanager.ViewManager', 'import com.facebook.react.modules.core.DeviceEventManagerModule', '',
        'class MayaScreenCaptureModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {',
        '  private var receiver: BroadcastReceiver? = null',
        '  override fun getName() = "MayaScreenCapture"',
        '  @Suppress("DEPRECATION")',
        '  override fun initialize() {',
        '    super.initialize()',
        '    val filter = IntentFilter().apply { addAction(MayaScreenCaptureContract.ACTION_FRAME); addAction(MayaScreenCaptureContract.ACTION_STARTED); addAction(MayaScreenCaptureContract.ACTION_STOPPED); addAction(MayaScreenCaptureContract.ACTION_DENIED) }',
        '    val localReceiver = object : BroadcastReceiver() {',
        '      override fun onReceive(context: Context?, intent: Intent?) {',
        '        when (intent?.action) {',
        '          MayaScreenCaptureContract.ACTION_FRAME -> { val map = Arguments.createMap(); map.putString("base64", intent.getStringExtra(MayaScreenCaptureContract.EXTRA_BASE64) ?: ""); emit("onScreenCaptureFrame", map) }',
        '          MayaScreenCaptureContract.ACTION_STARTED -> emit("onScreenCaptureStarted", Arguments.createMap())',
        '          MayaScreenCaptureContract.ACTION_STOPPED -> emit("onScreenCaptureStopped", Arguments.createMap())',
        '          MayaScreenCaptureContract.ACTION_DENIED -> emit("onScreenCaptureDenied", Arguments.createMap())',
        '        }', '      }', '    }',
        '    receiver = localReceiver',
        '    if (Build.VERSION.SDK_INT >= 33) reactContext.registerReceiver(localReceiver, filter, Context.RECEIVER_NOT_EXPORTED)',
        '    else reactContext.registerReceiver(localReceiver, filter)',
        '  }',
        '  @ReactMethod fun start(promise: Promise) {',
        '    val activity = reactContext.currentActivity',
        '    if (activity == null) { promise.reject("E_NO_ACTIVITY", "MAYA activity is not available"); return }',
        '    try { activity.startActivity(Intent(activity, MayaScreenCapturePermissionActivity::class.java)); promise.resolve(true) }',
        '    catch (error: Exception) { promise.reject("E_SCREEN_CAPTURE_START", error.message, error) }',
        '  }',
        '  @ReactMethod fun stop(promise: Promise) {',
        '    try { reactContext.startService(Intent(reactContext, MayaScreenCaptureService::class.java).setAction(MayaScreenCaptureContract.ACTION_STOP)); promise.resolve(true) }',
        '    catch (error: Exception) { promise.reject("E_SCREEN_CAPTURE_STOP", error.message, error) }',
        '  }',
        '  private fun launchSystemIntent(intent: Intent, promise: Promise, errorCode: String) {',
        '    val activity = reactContext.currentActivity',
        '    if (activity == null) { promise.reject("E_NO_ACTIVITY", "MAYA activity is not available"); return }',
        '    try { activity.startActivity(intent); promise.resolve(true) } catch (error: Exception) { promise.reject(errorCode, error.message, error) }',
        '  }',
        '  @ReactMethod fun openSystemSetting(setting: String, promise: Promise) {',
        '    val intent = when (setting) {',
        '      "general" -> Intent(Settings.ACTION_SETTINGS)',
        '      "accessibility" -> Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)',
        '      "notifications" -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)',
        '      "default_apps" -> Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)',
        '      "app" -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + reactContext.packageName))',
        '      else -> { promise.reject("E_INVALID_SETTING", "This settings destination is not allowlisted"); return }',
        '    }',
        '    launchSystemIntent(intent, promise, "E_OPEN_SETTINGS")',
        '  }',
        '  @ReactMethod fun setAlarm(hour: Int, minute: Int, label: String, promise: Promise) {',
        '    if (hour !in 0..23 || minute !in 0..59) { promise.reject("E_INVALID_ALARM", "Alarm time is invalid"); return }',
        '    val intent = Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, hour).putExtra(AlarmClock.EXTRA_MINUTES, minute).putExtra(AlarmClock.EXTRA_MESSAGE, label.take(80)).putExtra(AlarmClock.EXTRA_SKIP_UI, false)',
        '    launchSystemIntent(intent, promise, "E_SET_ALARM")',
        '  }',
        '  @ReactMethod fun setTimer(seconds: Int, label: String, promise: Promise) {',
        '    if (seconds !in 1..86400) { promise.reject("E_INVALID_TIMER", "Timer must be between 1 second and 24 hours"); return }',
        '    val intent = Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, seconds).putExtra(AlarmClock.EXTRA_MESSAGE, label.take(80)).putExtra(AlarmClock.EXTRA_SKIP_UI, false)',
        '    launchSystemIntent(intent, promise, "E_SET_TIMER")',
        '  }',
        '  @ReactMethod fun isAccessibilityServiceEnabled(promise: Promise) { promise.resolve(MayaAccessibilityService.isEnabled(reactContext)) }',
        '  @ReactMethod fun openAccessibilitySettings(promise: Promise) { launchSystemIntent(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS), promise, "E_ACCESSIBILITY_SETTINGS") }',
        '  @ReactMethod fun performGlobalAction(action: String, promise: Promise) {',
        '    val actionId = when (action) { "back" -> android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK; "home" -> android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME; "recents" -> android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_RECENTS; "notifications" -> android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS; "quick_settings" -> android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS; else -> { promise.reject("E_INVALID_GLOBAL_ACTION", "This global action is not allowlisted"); return } }',
        '    if (!MayaAccessibilityService.isEnabled(reactContext)) { promise.reject("E_ACCESSIBILITY_DISABLED", "Enable MAYA in Android Accessibility settings first"); return }',
        '    if (MayaAccessibilityService.perform(reactContext, actionId)) promise.resolve(true) else promise.reject("E_GLOBAL_ACTION_FAILED", "Android did not perform this action")',
        '  }',
        '  @ReactMethod fun addListener(eventName: String) {}',
        '  @ReactMethod fun removeListeners(count: Int) {}',
        '  private fun emit(name: String, params: WritableMap) { reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(name, params) }',
        '  override fun invalidate() { receiver?.let { try { reactContext.unregisterReceiver(it) } catch (_: Exception) {} }; receiver = null; try { reactContext.stopService(Intent(reactContext, MayaScreenCaptureService::class.java)) } catch (_: Exception) {}; super.invalidate() }',
        '}',
        '',
        'class MayaScreenCapturePackage : ReactPackage {',
        '  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> = listOf(MayaScreenCaptureModule(reactContext))',
        '  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()',
        '}'
      ].join('\n')
    };

    Object.entries(files).forEach(([name, source]) => fs.writeFileSync(path.join(javaDir, name), source));
    // Join XML source lines with actual LF characters so Android's XML parser can read the resource.
    fs.writeFileSync(path.join(resDir, 'maya_accessibility_service.xml'), [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"',
      '  android:accessibilityEventTypes="typeWindowStateChanged"',
      '  android:accessibilityFeedbackType="feedbackGeneric"',
      '  android:notificationTimeout="100"',
      '  android:canRetrieveWindowContent="false"',
      '  android:canPerformGestures="false"',
      '  android:canRequestFilterKeyEvents="false"',
      '  android:description="@string/maya_accessibility_service_description"',
      ' />'
    ].join('\n'));
    const valuesDir = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'values');
    fs.mkdirSync(valuesDir, { recursive: true });
    const stringsPath = path.join(valuesDir, 'maya_accessibility_strings.xml');
    fs.writeFileSync(stringsPath, [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<resources><string name="maya_accessibility_service_description">MAYA uses only approved Android navigation actions such as Back, Home, Recents and Notifications. It does not read screen text or inspect app content.</string></resources>'
    ].join('\n'));
    fs.writeFileSync(path.join(resDir, 'maya_voice_interaction.xml'), [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<voice-interaction-service xmlns:android="http://schemas.android.com/apk/res/android"',
      '  android:sessionService="' + packageName + '.MayaVoiceInteractionSessionService"',
      '  android:supportsAssist="true"',
      ' />'
    ].join('\n'));
    return mod;
  }]);
  return config;
}

module.exports = withMayaVoiceAssistant;
