# Prototype elimination — first consolidated implementation

M41: connected artifact defines strict fixture boundary; legacy fixture endpoints return 404 and staging record reads require a signed-in account. Static demo artifact remains separate.
M42–M46: account route, persistent roster registration (farmer/buyer only, disabled until host enables it), administrator approval/suspension, profile, password change and shared login throttling. Registration is NOT identity verification. Existing username owner keys remain immutable; new accounts receive GUIDs but full owner migration is deferred. Central account page does not yet replace all embedded login forms.
M47: authenticated counts and recent status per enabled collection; not a full farm dashboard.
M48–M60: operational workflows, actual external provider configuration, full localization, notifications, media, scalable JSON, and full hosted acceptance remain outstanding.

Host: configure private roster as described in M31–M34; do not edit it concurrently with the API. Keep account file and its lock outside web roots; chmod 0600, private directory permissions. Set KRISHIGO_JSON_REGISTRATION=enabled only after approved protected host validation. Do not enable on a public host until abuse protection and privacy review pass. Registration grants no privileged role and requires admin approval. Account status is not KYC. Backup roster separately; transient account-rate.json should be excluded from durable data backups. No provider keys, SMTP, OTP, payment, or real external data supplied.
