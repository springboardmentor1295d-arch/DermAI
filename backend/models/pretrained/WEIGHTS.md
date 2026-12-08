# Pretrained backbone weights

These two Keras Applications ImageNet backbone files are included to make the DermAI transfer-learning runs reproducible without downloading weights at training time.

| Architecture | File | Upstream source | SHA-256 |
| --- | --- | --- | --- |
| EfficientNet-B0, no classifier head | `efficientnetb0_notop.h5` | [Keras Applications](https://storage.googleapis.com/keras-applications/efficientnetb0_notop.h5) | `0683edcf6151811fb3ddd6f098ac48df644d74592c4919a5acdee1c37554add2` |
| MobileNetV3-Large 1.0, 224px, no classifier head | `mobilenet_v3_large_224_1.0_float_no_top_v2.h5` | [Keras Applications](https://storage.googleapis.com/tensorflow/keras-applications/mobilenet_v3/weights_mobilenet_v3_large_224_1.0_float_no_top_v2.h5) | `88252c55061fd4434ccc4c37fd7bb71c8832e9453190e4d8326a7adf58577411` |

The files load into the matching `tf.keras.applications` backbones. Upstream Keras project source and license: [keras-team/keras](https://github.com/keras-team/keras).
