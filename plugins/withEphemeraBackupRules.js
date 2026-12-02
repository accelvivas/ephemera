const fs = require('node:fs');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const BACKUP_RULES_FILENAME = 'ephemera_backup_rules.xml';
const DATA_EXTRACTION_RULES_FILENAME = 'ephemera_data_extraction_rules.xml';

const FULL_BACKUP_CONTENT_XML = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
  <exclude domain="database" path="." />
  <exclude domain="file" path="images" />
  <exclude domain="file" path="seal-intents" />
  <exclude domain="file" path="delete-intents" />
  <exclude domain="sharedpref" path="." />
</full-backup-content>
`;

const DATA_EXTRACTION_RULES_XML = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    <exclude domain="database" path="." />
    <exclude domain="file" path="images" />
    <exclude domain="file" path="seal-intents" />
    <exclude domain="file" path="delete-intents" />
    <exclude domain="sharedpref" path="." />
  </cloud-backup>
  <device-transfer>
    <exclude domain="database" path="." />
    <exclude domain="file" path="images" />
    <exclude domain="file" path="seal-intents" />
    <exclude domain="file" path="delete-intents" />
    <exclude domain="sharedpref" path="." />
  </device-transfer>
</data-extraction-rules>
`;

/**
 * Persistent Expo config plugin for EPH-SEC-001:
 * Disables Android Auto Backup and explicitly excludes Ephemera's SQLite database,
 * permanent photographs, recovery intents, and preferences from cloud backup and
 * device-to-device transfer across Android <= 11 and Android 12+.
 */
function withEphemeraBackupRules(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    if (application && application.$) {
      application.$['android:allowBackup'] = 'false';
      application.$['android:fullBackupContent'] = '@xml/ephemera_backup_rules';
      application.$['android:dataExtractionRules'] = '@xml/ephemera_data_extraction_rules';
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const xmlDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml'
      );
      await fs.promises.mkdir(xmlDir, { recursive: true });
      await fs.promises.writeFile(
        path.join(xmlDir, BACKUP_RULES_FILENAME),
        FULL_BACKUP_CONTENT_XML,
        'utf8'
      );
      await fs.promises.writeFile(
        path.join(xmlDir, DATA_EXTRACTION_RULES_FILENAME),
        DATA_EXTRACTION_RULES_XML,
        'utf8'
      );
      return modConfig;
    },
  ]);

  return config;
}

module.exports = withEphemeraBackupRules;
