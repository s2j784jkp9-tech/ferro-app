Pod::Spec.new do |s|
  s.name           = 'FerroLive'
  s.version        = '1.0.0'
  s.summary        = 'The lock screen workout and the Done button on reminders'
  s.author         = 'Ferro'
  s.homepage       = 'https://github.com/s2j784jkp9-tech/ferro-app'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.swift_version  = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'ExpoNotifications'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
