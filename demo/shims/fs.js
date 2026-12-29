// Demo nie ma dysku: brak pliku .env i katalogu dist/.
export default {
  mkdirSync() {},
  existsSync: () => false,
};
