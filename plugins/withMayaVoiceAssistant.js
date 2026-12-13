const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

function withMayaVoiceAssistant(config) {
  const packageName = config.android && config.android.package;
  if (!packageName) throw new Error('MAYA: android.package must be configured.');
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const app = manifest.application && manifest.application[0];
    if (!app) throw new Error('MAYA: Android application manifest entry not found.');
    app.service = app.service || [];
    const addService = (name, action, withMetadata) => {
      app.service = app.service.filter((item) => item.$?.['android:name'] !== name && item.$?.['android:name'] !== packageName + name.replace(/^\./, '.'));
      const service = {
        $: {
          'android:name': name,
          'android:permission': 'android.permission.BIND_VOICE_INTERACTION',
          'android:exported': 'true'
        },
        'intent-filter': [{ action: [{ $: { 'android:name': action } }] }]
      };
      if (withMetadata) {
        service['meta-data'] = [{
          $: {
            'android:name': 'android.voice_interaction',
            'android:resource': '@xml/maya_voice_interaction'
          }
        }];
      }
      app.service.push(service);
    };
    addService('.MayaVoiceInteractionService', 'android.service.voice.VoiceInteractionService', true);
    addService('.MayaVoiceInteractionSessionService', 'android.service.voice.VoiceInteractionSessionService', false);
    return mod;
  });

  config = withDangerousMod(config, ['android', async (mod) => {
    const packagePath = packageName.split('.').join(path.sep);
    const javaDir = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java', packagePath);
    const resDir = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    fs.mkdirSync(javaDir, { recursive: true });
    fs.mkdirSync(resDir, { recursive: true });

    fs.writeFileSync(path.join(javaDir, 'MayaVoiceInteractionService.kt'), `package ${packageName}

import android.service.voice.VoiceInteractionService

class MayaVoiceInteractionService : VoiceInteractionService()
`);

    fs.writeFileSync(path.join(javaDir, 'MayaVoiceInteractionSessionService.kt'), `package ${packageName}

import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import android.content.Intent
import android.os.Bundle

class MayaVoiceInteractionSessionService : VoiceInteractionSessionService() {
  override fun onNewSession(args: Bundle): VoiceInteractionSession {
    return MayaVoiceInteractionSession(this)
  }
}

class MayaVoiceInteractionSession(private val hostContext: android.content.Context) : VoiceInteractionSession(hostContext) {
  override fun onShow(args: Bundle?, showFlags: Int) {
    super.onShow(args, showFlags)
    val intent = Intent(hostContext, MainActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    startVoiceActivity(intent)
    hide()
  }
}
`);

    fs.writeFileSync(path.join(resDir, 'maya_voice_interaction.xml'), `<?xml version="1.0" encoding="utf-8"?>
<voice-interaction-service xmlns:android="http://schemas.android.com/apk/res/android"
  android:sessionService="${packageName}.MayaVoiceInteractionSessionService"
  android:supportsAssist="true"
  android:supportsLaunchFromKeyguard="false" />
`);
    return mod;
  }]);
  return config;
}

module.exports = withMayaVoiceAssistant;
