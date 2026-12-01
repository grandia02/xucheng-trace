#include <jni.h>
#include "lame/lame.h"

/* LAME is built as a separate LGPL shared library; this JNI bridge is project code. */
JNIEXPORT jlong JNICALL
Java_io_github_rubahness_audioextractor_LameEncoder_nativeInit(
        JNIEnv *env, jobject thiz, jint sampleRate, jint channels, jint bitrateKbps,
        jstring title, jstring artist, jstring album, jstring year,
        jstring track, jstring genre, jbyteArray albumArt) {
    lame_global_flags *gf = lame_init();
    if (!gf) return 0;
    lame_set_in_samplerate(gf, sampleRate);
    lame_set_out_samplerate(gf, sampleRate);
    lame_set_num_channels(gf, channels);
    lame_set_mode(gf, channels == 1 ? MONO : JOINT_STEREO);
    lame_set_brate(gf, bitrateKbps);
    lame_set_quality(gf, 2);
    lame_set_bWriteVbrTag(gf, 0);
    if (lame_init_params(gf) < 0) { lame_close(gf); return 0; }
    return (jlong) gf;
}
JNIEXPORT jint JNICALL
Java_io_github_rubahness_audioextractor_LameEncoder_nativeEncode(
        JNIEnv *env, jobject thiz, jlong handle, jshortArray pcm, jint sampleCount, jbyteArray out) {
    lame_global_flags *gf = (lame_global_flags *) handle;
    jshort *pcmBuf = (*env)->GetShortArrayElements(env, pcm, NULL);
    jbyte *outBuf = (*env)->GetByteArrayElements(env, out, NULL);
    jsize outLen = (*env)->GetArrayLength(env, out);
    int channels = lame_get_num_channels(gf);
    int frames = channels == 1 ? sampleCount : sampleCount / 2;
    int n = channels == 1
        ? lame_encode_buffer(gf, pcmBuf, pcmBuf, frames, (unsigned char *) outBuf, outLen)
        : lame_encode_buffer_interleaved(gf, pcmBuf, frames, (unsigned char *) outBuf, outLen);
    (*env)->ReleaseShortArrayElements(env, pcm, pcmBuf, JNI_ABORT);
    (*env)->ReleaseByteArrayElements(env, out, outBuf, 0);
    return n;
}
JNIEXPORT jint JNICALL
Java_io_github_rubahness_audioextractor_LameEncoder_nativeFlush(
        JNIEnv *env, jobject thiz, jlong handle, jbyteArray out) {
    lame_global_flags *gf = (lame_global_flags *) handle;
    jbyte *outBuf = (*env)->GetByteArrayElements(env, out, NULL);
    jsize outLen = (*env)->GetArrayLength(env, out);
    int n = lame_encode_flush(gf, (unsigned char *) outBuf, outLen);
    (*env)->ReleaseByteArrayElements(env, out, outBuf, 0);
    return n;
}
JNIEXPORT void JNICALL
Java_io_github_rubahness_audioextractor_LameEncoder_nativeClose(
        JNIEnv *env, jobject thiz, jlong handle) {
    lame_close((lame_global_flags *) handle);
}
