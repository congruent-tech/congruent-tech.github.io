---
layout: insight
title: "TLS Handshake in IoT: How Devices Create Secure Connections"
permalink: /en/insights/iot/tls-handshake-iot-explained/
categories: [IoT, Security, Networking]
tags: [tls, ssl, handshake, iot-security, esp32, aws-iot, mutual-authentication]
excerpt: "Learn how the TLS handshake works for IoT devices, with an ESP32 + AWS IoT Core mutual-authentication example, real mbedTLS error codes, and common config mistakes."
date: 2025-09-02
author: "Arash Kashi"
---

# TLS Handshake in IoT: The Secret Handshake

Before reading this, understand [Public Keys](/en/insights/iot/public-private-keys-explained/), [Digital Certificates](/en/insights/iot/digital-certificates-explained/), and [Digital Signatures](/en/insights/iot/digital-signatures-explained/).

The **TLS handshake** is like a **secret handshake between friends** — both parties prove their identity and agree on a secret code for their conversation.

---

## The Secret Handshake Analogy

**Meeting a Friend:**
1. "Hi, I'm Alice" (introduce yourself)
2. "Prove it - what's our secret word?" (challenge)
3. "Pineapple!" (respond with proof)
4. "OK, let's use cipher #7 for today" (agree on encryption)

**TLS Handshake:**
1. "Hello, I'm ESP32-001" (Client Hello)
2. "Prove it - here's my certificate" (Server Hello + Certificate)
3. Device verifies certificate + sends its own
4. Both agree on encryption keys

---

## TLS 1.2 Handshake Flow

AWS IoT Core requires **mutual TLS**, so unlike a browser visiting a website, both sides present and verify a certificate:

```mermaid
sequenceDiagram
    participant D as ESP32 Device
    participant A as AWS IoT Core

    D->>A: 1. ClientHello (ciphers, random)
    A->>D: 2. ServerHello (chosen cipher, random)
    A->>D: 3. Certificate (AWS IoT certificate)
    A->>D: 4. CertificateRequest (want client cert)
    A->>D: 5. ServerHelloDone
    D->>A: 6. Certificate (device certificate)
    D->>A: 7. ClientKeyExchange (encrypted key)
    D->>A: 8. CertificateVerify (proof of private key)
    D->>A: 9. ChangeCipherSpec
    D->>A: 10. Finished (encrypted summary)
    A->>D: 11. ChangeCipherSpec
    A->>D: 12. Finished (encrypted summary)

    Note over D,A: 🔐 Secure MQTT traffic begins
```

---

## What's Actually Inside ClientHello and ServerHello

If you inspect a handshake in Wireshark, this is the shape of the two opening messages (field names, not literal bytes from a specific capture):

```
Client Hello
    Content Type: Handshake (22)
    Version: TLS 1.2 (0x0303)
    Random: 32 bytes (timestamp + random data)
    Session ID: empty on a fresh connection
    Cipher Suites: list the client is willing to use, e.g.
        TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256 (0xc02f)
        TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256 (0xc02b)
    Extensions:
        server_name (SNI): the AWS IoT endpoint hostname
        ec_point_formats: uncompressed

Server Hello
    Content Type: Handshake (22)
    Version: TLS 1.2 (0x0303)
    Random: 32 bytes
    Session ID: empty (no session resumption yet)
    Cipher Suite: the single suite the server picked from the client's list
    Compression Method: null
```

The server's choice of cipher suite in `ServerHello` is what actually gets used for the rest of the connection — the client only proposes.

---

## ESP32 TLS Configuration

```c
// mbedTLS configuration for AWS IoT (via ESP-TLS)
esp_tls_cfg_t tls_cfg = {
    .cacert_buf = aws_root_ca_pem,
    .cacert_bytes = strlen(aws_root_ca_pem) + 1,
    .clientcert_buf = device_cert_pem,
    .clientcert_bytes = strlen(device_cert_pem) + 1,
    .clientkey_buf = device_key_pem,
    .clientkey_bytes = strlen(device_key_pem) + 1,
    .timeout_ms = 10000,
    .keep_alive_cfg = &keep_alive_cfg,
    .skip_common_name = false,  // Verify server hostname against the cert CN/SAN
};

// Establish TLS connection
esp_tls_t *tls = esp_tls_conn_new_sync("a3l4xd5...iot.us-east-1.amazonaws.com",
                                       8883, &tls_cfg);
```

`cacert_buf`, `clientcert_buf`, `clientkey_buf`, `timeout_ms`, `keep_alive_cfg`, and `skip_common_name` are real fields on `esp_tls_cfg_t` in ESP-IDF's `esp_tls.h`.

---

## Mutual TLS Authentication (mTLS)

Unlike web browsers, IoT devices use **mutual authentication**:

| Connection Type | Client Auth | Server Auth |
|----------------|-------------|-------------|
| **HTTPS (web)** | ❌ Optional | ✅ Required |
| **AWS IoT** | ✅ Required | ✅ Required |

Conceptually, each side runs its own verification against the other's certificate chain:

```
Device side:
  Verify AWS IoT's certificate against the trusted root CA
  (esp_tls does this internally via cacert_buf during the handshake)

AWS IoT Core side:
  Verify the device certificate is registered and active,
  and that its policy allows the requested action (connect/publish/subscribe)
```

---

## Cipher Suites Explained

**Format:** `TLS_KEYEXCHANGE_AUTHENTICATION_WITH_ENCRYPTION_MAC`

### **A Common ESP32/AWS IoT Cipher**
```
TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256
│     │     │         │       │       └── Hash: SHA-256
│     │     │         │       └────────── Mode: GCM (auth + encrypt)
│     │     │         └────────────────── Encryption: AES-128
│     │     └──────────────────────────── Authentication: ECDSA
│     └────────────────────────────────── Key Exchange: ECDHE
└──────────────────────────────────────── Protocol: TLS
```

**Why This Cipher Is a Good Fit for Microcontrollers**
- **ECDHE**: Perfect Forward Secrecy — a compromised long-term key can't decrypt past sessions
- **ECDSA**: smaller keys and faster verification than RSA at an equivalent security level
- **AES-128**: many MCUs (including ESP32) have hardware AES acceleration
- **GCM**: an AEAD mode — encryption and integrity check in one pass, no separate MAC step

---

## Key Exchange Mathematics

### **ECDHE (Elliptic Curve Diffie-Hellman Ephemeral)**
```
Device generates: private_a, public_A = private_a × G
Server generates: private_b, public_B = private_b × G

Shared secret = private_a × public_B = private_b × public_A

Both sides compute the same secret without ever transmitting a private key.
```

### **Session Key Derivation**
```c
// Both sides compute identical keys from the same inputs
uint8_t master_secret[48];
uint8_t client_random[32];
uint8_t server_random[32];

// PRF = Pseudo-Random Function (TLS 1.2)
prf_tls12(master_secret, "key expansion",
          server_random, client_random, key_material, 128);

// Expands into separate keys for each direction:
struct {
    uint8_t client_mac_key[32];
    uint8_t server_mac_key[32];
    uint8_t client_enc_key[16];
    uint8_t server_enc_key[16];
} key_material;
```

---

## Common TLS Errors in IoT

These are real mbedTLS error codes you'll hit in ESP-IDF logs:

### **Certificate Verification Failed**
```
mbedtls_ssl_handshake returned -0x2700
MBEDTLS_ERR_X509_CERT_VERIFY_FAILED
```
**Causes:**
- Wrong or missing CA certificate in `cacert_buf`
- Expired device certificate
- Device clock not synced yet (cert looks "not yet valid" or "expired")

### **Handshake Timeout**
```
mbedtls_ssl_handshake returned -0x6800
MBEDTLS_ERR_SSL_TIMEOUT
```
**Solutions:**
- Increase `timeout_ms`
- Check network connectivity / DNS resolution
- Confirm the endpoint and port (8883 for AWS IoT Core over MQTT+TLS) are reachable

### **Out of Memory**
```
mbedtls_ssl_setup returned -0x7F00
MBEDTLS_ERR_SSL_ALLOC_FAILED
```
**Solutions:**
- Increase heap size / check for fragmentation in `sdkconfig`
- Free unused buffers before starting the TLS connection
- Use hardware crypto acceleration where available to reduce mbedTLS's own working memory

The exact memory and time budget for a handshake depends heavily on your mbedTLS build config (which ciphers are compiled in, RSA vs ECDSA, buffer sizes) and network conditions — profile your own firmware rather than relying on a number from a blog post.

---

## TLS 1.3 vs TLS 1.2 in IoT

| Feature | TLS 1.2 | TLS 1.3 |
|---------|---------|---------|
| **Handshake** | 2 round trips | 1 round trip (0-RTT possible with resumption) |
| **Cipher negotiation** | Client proposes many suites | Small, curated AEAD-only suite list |
| **ESP32 / ESP-IDF Support** | ✅ Full, default | ⚠️ Experimental, client-side only (`CONFIG_MBEDTLS_SSL_PROTO_TLS1_3`) |
| **AWS IoT Core Support** | ✅ Yes | ✅ Yes |

Fewer round trips generally means lower connection latency, but the actual gain depends on your network — measure it on your own link rather than assuming a fixed percentage.

---

## TLS Implementation in ESP-IDF

```c
// Low-level mbedTLS (most control)
mbedtls_ssl_context ssl;
mbedtls_ssl_config conf;
mbedtls_x509_crt cert;
mbedtls_pk_context pkey;

// Mid-level ESP-TLS (easier, still explicit)
esp_tls_t *tls = esp_tls_init();
esp_tls_conn_new_sync(hostname, port, &cfg);

// MQTT over TLS (highest level) — ESP-IDF v5.x nested config
esp_mqtt_client_config_t mqtt_cfg = {
    .broker.address.uri = "mqtts://a3l4xd5...iot.us-east-1.amazonaws.com:8883",
    .broker.verification.certificate = aws_root_ca_pem,
    .credentials.authentication.certificate = device_cert_pem,
    .credentials.authentication.key = device_key_pem,
};
```

**Version note:** the `esp_mqtt_client_config_t` layout above is for ESP-IDF v5.x, which nests fields under `broker` and `credentials`. Pre-v5 IDF used a flatter struct (`.transport = MQTT_TRANSPORT_OVER_SSL`, `.cert_pem`, `.key_pem`, `.host`, `.port`). Check the ESP-MQTT docs for the IDF version you're actually building against — copying a field name from the wrong version is a common source of build errors.

---

## Security Considerations

### **✅ Best Practices**
```c
// Always verify the server certificate — don't skip hostname checking
cfg.skip_common_name = false;

// Provide a real CA cert (or use ESP-IDF's certificate bundle)
cfg.cacert_buf = aws_root_ca_pem;
cfg.cacert_bytes = strlen(aws_root_ca_pem) + 1;

// Restrict to a known-strong cipher suite list if your app needs to
cfg.ciphersuites_list = strong_ciphers;

// Check the handshake return code — don't assume success
int ret = esp_tls_conn_new_sync(hostname, port, &cfg);
if (ret != 1) {
    // handle/log the failure, don't proceed to MQTT connect
}
```

### **❌ Common Mistakes**
```c
// BAD: disables hostname verification — accepts any cert with a valid chain
cfg.skip_common_name = true;

// BAD: no CA cert provided — server identity isn't actually checked
cfg.cacert_buf = NULL;

// BAD: no timeout / no return-code check — can hang indefinitely
while (esp_tls_conn_new_sync(hostname, port, &cfg) == 0) {
    // busy-retrying forever, no backoff, no error path
}
```

---

## Next Steps

- **Learn about [Claim vs Device Credentials →](/en/insights/iot/claim-device-credentials-explained/)** (different certificate types)
- **Understand [AWS IoT Fleet Provisioning →](/en/insights/iot/aws-iot-fleet-provisioning-flow/)** (using TLS for provisioning)

The TLS handshake is your device's **security checkpoint** — it ensures both you and AWS are who you claim to be before any sensitive data flows.
