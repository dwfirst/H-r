"use strict";

const HorTelemetryDB = (() => {
  const DATABASE = "HorTelemetryDB";
  const STORE = "profiles";
  let connection;

  const open = () => {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore(STORE, { keyPath: "domain" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    return connection;
  };

  const transact = async (mode, operation) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      let result;
      request.onsuccess = () => {
        result = request.result;
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || request.error);
      transaction.onabort = () => reject(transaction.error);
    });
  };

  return {
    get(domain) {
      return transact("readonly", (store) => store.get(domain));
    },
    put(profile) {
      return transact("readwrite", (store) => store.put(profile));
    },
    clear() {
      return transact("readwrite", (store) => store.clear());
    }
  };
})();
