plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
 namespace = "com.xucheng.anmian"
 compileSdk = 35
 defaultConfig { applicationId = "com.xucheng.anmian"; minSdk = 29; targetSdk = 35; versionCode = 100; versionName = "1.0.0" }
 compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
 kotlinOptions { jvmTarget = "17" }
}