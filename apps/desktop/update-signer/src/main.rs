//! Signs the desktop app's updates with a post-quantum key (SLH-DSA, FIPS
//! 205). The app's updater checks such signatures, but Tauri's own command
//! makes only Ed25519 keys. Keys and signatures are in Tauri's format.
//!
//!   update-signer generate <key file>
//!   update-signer sign <public key> <version> <installer>...
//!
//! `sign` reads the key and its password from TAURI_SIGNING_PRIVATE_KEY and
//! TAURI_SIGNING_PRIVATE_KEY_PASSWORD, and writes <installer>.sig.
use base64::{engine::general_purpose::STANDARD, Engine};
use minisign::{KeyAlgorithm, KeyPair, SecretKey, SecretKeyBox};
use std::{env, error::Error, fs, io::Write, os::unix::fs::OpenOptionsExt, path::Path};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

fn main() -> Result<()> {
    let args: Vec<String> = env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args[..] {
        ["generate", path] => generate(path),
        ["sign", public_key, version, ref installers @ ..] if !installers.is_empty() => {
            let key = secret_key()?;
            for path in installers {
                let name = Path::new(path)
                    .file_name()
                    .ok_or("no file name")?
                    .to_string_lossy();
                let signature = sign(&key, public_key, &fs::read(path)?, version, &name)?;
                fs::write(format!("{path}.sig"), signature)?;
                println!("signed: {path}");
            }
            Ok(())
        }
        _ => Err(
            "usage: update-signer generate <key file> | sign <public key> <version> <installer>..."
                .into(),
        ),
    }
}

/// Asks for a password; never replaces a key that exists.
fn generate(path: &str) -> Result<()> {
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(path)?;
    let pair = match KeyPair::generate_encrypted_keypair(KeyAlgorithm::SlhDsa, None) {
        Ok(pair) => pair,
        Err(error) => {
            fs::remove_file(path)?; // the empty one made above
            return Err(error.into());
        }
    };
    file.write_all(
        STANDARD
            .encode(pair.sk.to_box(None)?.to_string())
            .as_bytes(),
    )?;
    let public_key = STANDARD.encode(pair.pk.to_box()?.into_string());
    fs::write(format!("{path}.pub"), &public_key)?;
    println!("Private key: {path}\nPublic key: {path}.pub\n{public_key}");
    Ok(())
}

fn secret_key() -> Result<SecretKey> {
    let key = text(&env::var("TAURI_SIGNING_PRIVATE_KEY")?)?;
    let password = env::var("TAURI_SIGNING_PRIVATE_KEY_PASSWORD").unwrap_or_default();
    Ok(SecretKeyBox::from_string(&key)?.into_secret_key(Some(password))?)
}

/// The signature, checked as the app will check it: one it would refuse
/// stops the build.
fn sign(
    key: &SecretKey,
    public_key: &str,
    data: &[u8],
    version: &str,
    name: &str,
) -> Result<String> {
    let comment = format!("file:{name}\tversion:{version}");
    let signature = minisign::sign(None, key, data, Some(&comment), None)?.to_string();
    minisign_verify::PublicKey::decode(&text(public_key)?)?
        .verify(
            data,
            &minisign_verify::Signature::decode(&signature)?,
            false,
        )
        .map_err(|error| {
            format!("the app would refuse this signature, is it the right key? {error}")
        })?;
    Ok(STANDARD.encode(signature))
}

fn text(base64: &str) -> Result<String> {
    Ok(String::from_utf8(STANDARD.decode(base64.trim())?)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signs_only_what_the_app_with_this_public_key_takes() {
        let pair = |algorithm| KeyPair::generate_unencrypted_keypair(algorithm).unwrap();
        let public = |pair: &KeyPair| STANDARD.encode(pair.pk.to_box().unwrap().into_string());
        let (ours, other, old) = (
            pair(KeyAlgorithm::SlhDsa),
            pair(KeyAlgorithm::SlhDsa),
            pair(KeyAlgorithm::Ed25519),
        );

        let signature = sign(&ours.sk, &public(&ours), b"app", "1.2.3", "a.AppImage").unwrap();
        assert!(text(&signature)
            .unwrap()
            .contains("file:a.AppImage\tversion:1.2.3"));
        for wrong in [other, old] {
            assert!(sign(&wrong.sk, &public(&ours), b"app", "1.2.3", "a.AppImage").is_err());
        }
    }
}
