export function obfuscateLua(source: string) {
  if (!source.trim()) throw new Error('Please paste some Lua code first.')

  let nameIndex = 0
  const randomName = () => `lIIllI_${Math.random().toString(36).slice(2, 8)}_Ill_${nameIndex++}`
  const innerWrapper = randomName()
  const byteString = randomName()
  const loadEnv = randomName()
  const hexEncodedPayload = Array.from(new TextEncoder().encode(source), (byte) =>
    `\\x${byte.toString(16).padStart(2, '0')}`,
  ).join('')

  return `--[[ Encoded with ScriptsForExe.net ]]--\n` +
    `local ${innerWrapper} = function()\n` +
    ` local ${byteString} = "${hexEncodedPayload}"\n` +
    ` local ${loadEnv} = loadstring or (getgenv and getgenv().loadstring) or (shared and shared.loadstring)\n` +
    ` if not ${loadEnv} then\n` +
    ` error("\\x45\\x78\\x65\\x63\\x75\\x74\\x6f\\x72\\x20\\x4e\\x6f\\x74\\x20\\x53\\x75\\x70\\x70\\x6f\\x72\\x74\\x65\\x64")\n` +
    ` end\n` +
    ` return ${loadEnv}(${byteString})\n` +
    `end\n` +
    `local success, executionTarget = pcall(${innerWrapper})\n` +
    `if success and executionTarget then\n` +
    ` executionTarget()\n` +
    `else\n` +
    ` error("\\x43\\x6f\\x6d\\x70\\x69\\x6c\\x61\\x74\\x69\\x6f\\x6e\\x20\\x46\\x61\\x69\\x6c")\n` +
    `end\n`
}
