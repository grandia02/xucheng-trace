#include <jni.h>
#include <atomic>
#include <string>
#include <vector>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <algorithm>
#ifdef XUCHENG_LLAMA
#include "llama.h"
#endif
static std::atomic<bool> cancelled{false};
static std::mutex inference_mutex;
static void fail(JNIEnv* env,const char* msg) {
    jclass c=env->FindClass("java/lang/IllegalStateException");
    if(c)env->ThrowNew(c,msg);
}
extern "C" JNIEXPORT void JNICALL Java_com_xucheng_os_LocalModelEngine_nativeReset(JNIEnv*,jclass) {cancelled.store(false);}
extern "C" JNIEXPORT void JNICALL Java_com_xucheng_os_LocalModelEngine_nativeCancel(JNIEnv*,jclass) {cancelled.store(true);}
extern "C" JNIEXPORT jbyteArray JNICALL Java_com_xucheng_os_LocalModelEngine_nativeGenerate(JNIEnv* env,jclass,jstring path,jbyteArray input,jint max_tokens,jint threads) {
#ifndef XUCHENG_LLAMA
    fail(env,"This build needs an ARM64 Android process");return nullptr;
#else
    std::lock_guard<std::mutex> guard(inference_mutex);
    try {
        static std::once_flag init;
        std::call_once(init,[]{llama_backend_init();});
        if(cancelled.load())throw std::runtime_error("Cancelled");
        const char* p=env->GetStringUTFChars(path,nullptr);
        if(!p)throw std::runtime_error("Model path unavailable");
        std::string filename(p);env->ReleaseStringUTFChars(path,p);
        jsize size=env->GetArrayLength(input);
        if(size<=0||size>24000)throw std::runtime_error("Input too long");
        std::string prompt(size,'\0');
        env->GetByteArrayRegion(input,0,size,reinterpret_cast<jbyte*>(prompt.data()));
        auto mp=llama_model_default_params();
        mp.n_gpu_layers=0;mp.use_mmap=true;
        mp.progress_callback=[](float,void*) -> bool {return !cancelled.load();};
        std::unique_ptr<llama_model,decltype(&llama_model_free)> model(llama_model_load_from_file(filename.c_str(),mp),llama_model_free);
        if(!model)throw std::runtime_error(cancelled.load()?"Cancelled":"Cannot load GGUF model");
        const llama_vocab* vocab=llama_model_get_vocab(model.get());
        int n=llama_tokenize(vocab,prompt.data(),static_cast<int>(prompt.size()),nullptr,0,true,true);
        if(n>=0||-n>1536)throw std::runtime_error("Input exceeds the local context budget");
        std::vector<llama_token> tokens(static_cast<size_t>(-n));
        n=llama_tokenize(vocab,prompt.data(),static_cast<int>(prompt.size()),tokens.data(),static_cast<int>(tokens.size()),true,true);
        if(n<=0)throw std::runtime_error("Tokenization failed");
        auto cp=llama_context_default_params();
        cp.n_ctx=2048;cp.n_batch=128;cp.n_ubatch=128;
        cp.n_threads=std::max(1,std::min(4,static_cast<int>(threads)));cp.n_threads_batch=cp.n_threads;
        cp.abort_callback=[](void*) -> bool {return cancelled.load();};
        std::unique_ptr<llama_context,decltype(&llama_free)> ctx(llama_init_from_model(model.get(),cp),llama_free);
        if(!ctx)throw std::runtime_error("Cannot initialize model context");
        for(int i=0;i<n;i+=128){
            if(cancelled.load())throw std::runtime_error("Cancelled");
            auto batch=llama_batch_get_one(tokens.data()+i,std::min(128,n-i));
            if(llama_decode(ctx.get(),batch)!=0)throw std::runtime_error(cancelled.load()?"Cancelled":"Prompt decoding failed");
        }
        std::unique_ptr<llama_sampler,decltype(&llama_sampler_free)> sampler(llama_sampler_init_greedy(),llama_sampler_free);
        std::string result;
        int limit=std::max(1,std::min(384,static_cast<int>(max_tokens)));
        for(int i=0;i<limit;i++){
            if(cancelled.load())throw std::runtime_error("Cancelled");
            llama_token token=llama_sampler_sample(sampler.get(),ctx.get(),-1);
            if(llama_vocab_is_eog(vocab,token))break;
            char stack[512];int bytes=llama_token_to_piece(vocab,token,stack,sizeof(stack),0,false);
            if(bytes>=0)result.append(stack,bytes);
            else {std::vector<char> big(static_cast<size_t>(-bytes));bytes=llama_token_to_piece(vocab,token,big.data(),static_cast<int>(big.size()),0,false);if(bytes>0)result.append(big.data(),bytes);}
            if(result.size()>24000)break;
            if(llama_decode(ctx.get(),llama_batch_get_one(&token,1))!=0)throw std::runtime_error(cancelled.load()?"Cancelled":"Generation failed");
        }
        if(result.empty())throw std::runtime_error("Model produced no output");
        jbyteArray out=env->NewByteArray(static_cast<jsize>(result.size()));
        if(out)env->SetByteArrayRegion(out,0,static_cast<jsize>(result.size()),reinterpret_cast<const jbyte*>(result.data()));
        return out;
    } catch(const std::exception& e){fail(env,e.what());return nullptr;}
#endif
}
