((app) => {
  "use strict";

  const { DB_NAME, DB_STORE } = app.constants;
  let appearanceDB = null;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("IndexedDB unavailable"));
        return;
      }

      const request = indexedDB.open(DB_NAME, 1);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };

      request.onsuccess = () => {
        appearanceDB = request.result;
        resolve(appearanceDB);
      };

      request.onerror = () => reject(request.error);
    });
  }

  function dbSet(key, value) {
    return new Promise((resolve, reject) => {
      if (!appearanceDB) {
        reject(new Error("Database unavailable"));
        return;
      }

      const transaction = appearanceDB.transaction(
        DB_STORE,
        "readwrite"
      );

      transaction.objectStore(DB_STORE).put(value, key);

      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
  }

  function dbGet(key) {
    return new Promise((resolve, reject) => {
      if (!appearanceDB) {
        reject(new Error("Database unavailable"));
        return;
      }

      const transaction = appearanceDB.transaction(
        DB_STORE,
        "readonly"
      );

      const request = transaction.objectStore(DB_STORE).get(key);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function dbDelete(key) {
    return new Promise((resolve, reject) => {
      if (!appearanceDB) {
        reject(new Error("Database unavailable"));
        return;
      }

      const transaction = appearanceDB.transaction(
        DB_STORE,
        "readwrite"
      );

      transaction.objectStore(DB_STORE).delete(key);

      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
  }

  app.db = {
    openDatabase,
    set: dbSet,
    get: dbGet,
    delete: dbDelete
  };
})(window.Switchboard);
