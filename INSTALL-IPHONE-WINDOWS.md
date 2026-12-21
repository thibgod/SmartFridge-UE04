# Installer SmartFridge sur son iPhone ou iPad depuis Windows (xtool)

Pour les membres de l’équipe qui n’ont pas de Mac. Outil utilisé : [xtool](https://github.com/xtool-org/xtool)
(libre, licence MIT). Guide rédigé le 15/12/2026 pour **xtool 1.24.0**.

> **État : à valider.** Le guide vient de la documentation, du code et des tickets d’xtool. Il n’a pas encore été
> essayé de bout en bout sur un PC Windows. La première personne qui réussit (ou bloque) complète ce fichier.

## Comment ça marche

| Où | Quoi |
| --- | --- |
| Mac de l’équipe | Compile l’app et publie `SmartFridge-xtool.ipa` dans les [versions du dépôt](https://github.com/thibgod/SmartFridge/releases) |
| PC Windows (WSL) | `xtool install` signe ce fichier avec **votre** Apple ID et l’installe par câble |

**xtool ne compile pas SmartFridge sous Windows.** React Native n’est pas encore pris en charge
([réponse de l’auteur](https://github.com/xtool-org/xtool/discussions/347)). N’essayez ni `xtool dev`, ni `xtool setup`,
ni de télécharger Xcode ou Swift : rien de tout cela ne sert pour installer un `.ipa`.

## À savoir avant de commencer

- **iOS 16.4** ou plus récent.
- **Un vrai PC Windows x64** de préférence. Sur un PC Windows ARM, des utilisateurs signalent que le pilote Apple ne reconnaît
  pas l’iPhone. Une machine virtuelle UTM sur Mac ne convient pas : WSL 2 n’y démarre pas avec Windows 11 24H2
  ([ticket UTM 6821](https://github.com/utmapp/UTM/issues/6821)).
- **7 jours** : avec un compte Apple gratuit, l’app cesse de s’ouvrir après 7 jours. Relancez l’étape 5, les données restent.
- **3 apps** au maximum installées ainsi sur un même appareil.
- **Pas de widget** dans cette version : il perdrait l’accès aux données après la signature par xtool.
- **Une deuxième icône** : xtool change l’identifiant de l’app. Si SmartFridge a déjà été installé depuis le Mac, les deux
  apps cohabitent et ne partagent pas leurs données. Pour les reprendre : Réglages → **Exporter mes données**
  dans l’ancienne, puis **Restaurer une sauvegarde** dans la nouvelle.
- **Apple ID** : xtool passe par une interface privée d’Apple et conseille un **Apple ID secondaire**. L’identifiant
  d’appareil est créé par un service tiers ; l’adresse et le mot de passe ne sont envoyés qu’à Apple, selon xtool.
- **Mode développeur** : il doit rester activé sur l’iPhone. Certaines apps bancaires le refusent.

## Consignes pour l’IA (à copier dans votre assistant)

```text
Tu m’aides à installer SmartFridge sur mon iPhone depuis Windows avec xtool.
Lis INSTALL-IPHONE-WINDOWS.md en entier et suis les étapes dans l’ordre, une par une.

Règles :
1. Avant chaque commande, dis où elle se lance : PowerShell, PowerShell administrateur ou Ubuntu (WSL).
2. Ne me demande JAMAIS mon mot de passe Apple ni mon code de vérification, ne les écris dans aucune commande, aucun
   fichier ni aucun message. Je lance moi-même « xtool auth login » dans mon terminal et je les tape là.
3. N’essaie pas de compiler l’app iOS : pas de xtool dev, pas de xtool setup, pas de Xcode, pas de Swift,
   pas de « npx expo run:ios ».
4. N’utilise pas usbipd : il échoue souvent avec les iPhone. Passe par le service d’iTunes (étape 2).
5. Si C:\Users\<moi>\.wslconfig existe déjà, montre-le-moi et complète-le, ne l’écrase pas.
6. Demande-moi avant « wsl --shutdown » (cela arrête tout WSL, Docker compris), avant toute règle de pare-feu
   et avant de révoquer un certificat.
7. Ne désactive ni le pare-feu Windows, ni une protection de mon compte Apple.
8. Après chaque étape, lance sa vérification. Si elle échoue, arrête-toi, donne-moi le message exact et cherche-le
   dans « Dépannage » avant d’essayer autre chose.
9. Ne modifie pas le code de l’app et ne commite rien pour cette installation.
```

## 1. Préparer Windows (une seule fois)

1. Dans **PowerShell administrateur**, puis redémarrez le PC si c’est demandé :

   ```powershell
   wsl --install -d Ubuntu-24.04
   ```

2. Installez **iTunes** depuis le Microsoft Store et ouvrez-le.
3. Branchez l’iPhone par câble, déverrouillez-le, touchez **Se fier**. Il doit apparaître dans iTunes.

**Vérification** (PowerShell) : `TcpTestSucceeded` doit valoir `True`.

```powershell
Test-NetConnection 127.0.0.1 -Port 27015
```

## 2. Relier Ubuntu à l’iPhone (une seule fois)

### Méthode A : réseau « mirrored » (Windows 11 22H2 ou plus récent)

1. Dans `C:\Users\<vous>\.wslconfig` (créez-le s’il n’existe pas), ajoutez :

   ```ini
   [wsl2]
   networkingMode=mirrored
   ```

2. Dans PowerShell (arrête tout ce qui tourne dans WSL) :

   ```powershell
   wsl --shutdown
   ```

3. Dans **Ubuntu** :

   ```bash
   sudo apt-get update && sudo apt-get install -y libimobiledevice-utils curl
   echo 'export USBMUXD_SOCKET_ADDRESS=127.0.0.1:27015' >> ~/.bashrc
   source ~/.bashrc
   ```

**Vérification** (Ubuntu, iPhone branché et déverrouillé) : le nom de l’iPhone s’affiche.

```bash
ideviceinfo -k DeviceName
```

### Méthode B : redirection de port (Windows 10, ou si la méthode A échoue)

Retirez d’abord `networkingMode=mirrored` si vous l’aviez ajouté, puis `wsl --shutdown`.

1. Dans **PowerShell administrateur** (la règle n’ouvre que le port 27015, et seulement pour WSL) :

   ```powershell
   $wslHost = (wsl -d Ubuntu-24.04 -- ip route list default).Split(' ')[2]
   New-NetFirewallRule -DisplayName "WSL iPhone" -Direction Inbound -InterfaceAlias "vEthernet (WSL (Hyper-V firewall))" -Protocol TCP -LocalPort 27015 -Action Allow
   netsh interface portproxy set v4tov4 listenport=27015 listenaddress=$wslHost connectport=27015 connectaddress=127.0.0.1
   ```

   Si le nom d’interface est refusé, cherchez le bon avec `Get-NetAdapter -IncludeHidden -Name "vEthernet (WSL*"`.

2. Dans **Ubuntu** :

   ```bash
   sudo apt-get update && sudo apt-get install -y libimobiledevice-utils curl
   export USBMUXD_SOCKET_ADDRESS="$(ip route list default | awk '{print $3}'):27015"
   ideviceinfo -k DeviceName
   ```

L’adresse peut changer après un redémarrage : refaites alors la ligne `netsh` et la ligne `export`.
Pour tout retirer plus tard : `netsh interface portproxy reset` (efface **toutes** les redirections) et
`Remove-NetFirewallRule -DisplayName "WSL iPhone"`.

## 3. Installer xtool (une seule fois, dans Ubuntu)

```bash
cd ~
curl -fL "https://github.com/xtool-org/xtool/releases/download/1.24.0/xtool-$(uname -m).AppImage" -o xtool
sha256sum xtool
```

L’empreinte doit être exactement celle-ci, sinon arrêtez-vous :

| `uname -m` | SHA-256 |
| --- | --- |
| `x86_64` | `dbfd9d7216f077c84c171b688c4173c37c23ca76bf7fd185d1a9ae8a53dab59f` |
| `aarch64` | `4bc0515fed71efb86e82564f358efa0c4c6d76bf1bcfd4c5f256727b53ec59c8` |

```bash
chmod +x xtool && sudo mv xtool /usr/local/bin/
xtool --help
```

## 4. Se connecter à son Apple ID (à faire soi-même, pas l’IA)

Dans Ubuntu :

```bash
xtool auth login
```

Choisissez **1: Password**, puis tapez l’adresse, le mot de passe et le code reçu. Le compte doit avoir la
validation en deux étapes : la version 1.24.0 a un défaut connu avec les comptes qui ne l’ont pas.

**Vérification** : `xtool auth status` affiche `Logged in.`

## 5. Installer SmartFridge (et refaire tous les 7 jours)

1. Téléchargez `SmartFridge-xtool.ipa` depuis les [versions du dépôt](https://github.com/thibgod/SmartFridge/releases)
   (connecté à GitHub : le dépôt est privé). Il arrive dans `Téléchargements`.
2. iPhone branché, **déverrouillé**, iTunes ouvert. Dans Ubuntu, en remplaçant `<vous>` par votre nom d’utilisateur Windows :

   ```bash
   xtool install --usb "/mnt/c/Users/<vous>/Downloads/SmartFridge-xtool.ipa"
   ```

3. Au premier lancement, sur l’iPhone :
   - **Réglages → Confidentialité et sécurité → Mode développeur** : activez-le, l’iPhone redémarre. Le réglage n’apparaît
     parfois qu’après la première installation.
   - **Réglages → Général → VPN et gestion de l’appareil → votre Apple ID → Faire confiance**.

**Vérification** : `Successfully installed!` dans Ubuntu, puis l’app s’ouvre sur l’iPhone.

## Dépannage

| Message | Que faire |
| --- | --- |
| `AFCClient.Error.muxError`, ou bloqué sur `[Connecting]` | La liaison passe par usbipd ou par le mauvais service : vérifiez `echo $USBMUXD_SOCKET_ADDRESS`, refaites l’étape 2 ([ticket 19](https://github.com/xtool-org/xtool/issues/19)) |
| `Waiting for device to be connected...` sans fin | Ouvrez iTunes, rebranchez et déverrouillez l’iPhone, relancez `ideviceinfo -k DeviceName` |
| `0x8007054f` au démarrage de WSL | Le mode « mirrored » échoue sur ce PC : redémarrez Windows, sinon méthode B ([ticket 346](https://github.com/xtool-org/xtool/issues/346)) |
| `Code:` s’affiche mais aucun code n’arrive | Laissez xtool ouvert, commencez une connexion sur [account.apple.com](https://account.apple.com), n’y tapez pas le code reçu : tapez-le dans xtool ([explication](https://github.com/xtool-org/xtool/discussions/368)) |
| Toujours aucun code | Défaut connu avec la « Protection avancée des données » iCloud ([ticket 407](https://github.com/xtool-org/xtool/issues/407)). Ne la désactivez pas : prenez un Apple ID secondaire |
| `The following certificates must be revoked` | Les apps déjà installées avec ce même Apple ID (Xcode, AltStore, Sideloadly…) peuvent cesser de s’ouvrir. Répondez non si vous en avez, et prenez un Apple ID secondaire |
| `dlopen(): error loading libfuse.so.2` ou erreur FUSE | `sudo apt-get install -y libfuse2t64 fuse3`, ou ajoutez `--appimage-extract-and-run` juste après `xtool` |
| `access denied` dans WSL | Redémarrez le PC ([ticket 27](https://github.com/xtool-org/xtool/issues/27)) |
| L’app ne s’ouvre plus après une semaine | Normal avec un compte gratuit : refaites l’étape 5 |

## Pour la personne qui a le Mac : publier une nouvelle version

Sur `main` à jour, après `npm ci` :

```bash
./scripts/build-ipa-xtool.sh
```

Puis joindre `dist/SmartFridge-xtool.ipa` à une nouvelle version GitHub. Le fichier n’est pas signé et ne contient aucun
identifiant Apple. Le script refuse de compiler si un marqueur `TEMPORAIRE` est resté dans `src`.
