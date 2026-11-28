export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_HEX = "0xaa36a7";

export const CONTRACT_ADDRESSES = {
    roleManager: "0x139BD5fCa7d9180Ca8FacC03f5eC685Cc30c9425",
    milkBatch: "0x0dC869220cD0a8cd496556631912d43dFC264528",
    cheeseProduction: "0x7665be6be9785bfeBDD3D69Ab3d8846BbcD54A93",
    distribution: "0x3C82b94F9920B20e620eE4EFCD5e4783A8917224",
    retail: "0xd619203FFD16804Aa0548B9c22A427dDBC2138Cd"
};

// ROLE MANAGER
export const ROLE_MANAGER_ABI = [
    "function DEFAULT_ADMIN_ROLE() view returns (bytes32)",
    "function FARMER_ROLE() view returns (bytes32)",
    "function CHEESEMAKER_ROLE() view returns (bytes32)",
    "function DISTRIBUTOR_ROLE() view returns (bytes32)",
    "function RETAILER_ROLE() view returns (bytes32)",

    "function hasRole(bytes32 role, address account) view returns (bool)",

    "function isFarmer(address account) view returns (bool)",
    "function isCheesemaker(address account) view returns (bool)",
    "function isDistributor(address account) view returns (bool)",
    "function isRetailer(address account) view returns (bool)",

    "function registerFarmer(address account)",
    "function registerCheesemaker(address account)",
    "function registerDistributor(address account)",
    "function registerRetailer(address account)",

    "function removeParticipant(address account, bytes32 role)"
];

// MILK BATCH
export const MILK_BATCH_ABI = [
    "function farmerRole() view returns (bytes32)",
    "function roleManager() view returns (address)",

    "function milkBatchExists(bytes32 batchId) view returns (bool)",

    "function registerMilkBatch(bytes32 batchId, string origin, uint256 collectionDate, uint256 quantityLitres, string metadataURI)",

    "function getMilkBatch(bytes32 batchId) view returns (bytes32 batchId, address farmer, string origin, uint256 collectionDate, uint256 quantityLitres, string metadataURI, bool exists)"
];

// CHEESE PRODUCTION
export const CHEESE_PRODUCTION_ABI = [
    "function roleManager() view returns (address)",
    "function milkBatch() view returns (address)",

    "function cheeses(bytes32 cheeseId) view returns (bytes32 id, bytes32 milkBatchId, address cheesemaker, string cheeseType, uint256 productionDate, uint256 quantityKg, uint256 agingStartDate, uint256 agingDurationDays, int256 storageTemperature, uint256 storageHumidity, bool agingCompleted, bool exists)",

    "function registerCheese(bytes32 cheeseId, bytes32 milkBatchId, string cheeseType, uint256 quantityKg)",

    "function startAging(bytes32 cheeseId, uint256 durationDays)",

    "function updateStorageConditions(bytes32 cheeseId, int256 temperature, uint256 humidity)",

    "function completeAging(bytes32 cheeseId)",

    "function getCheese(bytes32 cheeseId) view returns (tuple(bytes32 id, bytes32 milkBatchId, address cheesemaker, string cheeseType, uint256 productionDate, uint256 quantityKg, uint256 agingStartDate, uint256 agingDurationDays, int256 storageTemperature, uint256 storageHumidity, bool agingCompleted, bool exists))"
];

// DISTRIBUTION
export const DISTRIBUTION_ABI = [
    "function cheeseProduction() view returns (address)",
    "function roleManager() view returns (address)",

    "function productOwner(bytes32 cheeseId) view returns (address)",

    "function registerShipment(bytes32 shipmentId, bytes32 cheeseId, address retailer, string destination)",

    "function transferOwnership(bytes32 shipmentId)",

    "function shipments(bytes32 shipmentId) view returns (bytes32 shipmentId, bytes32 cheeseId, address distributor, address retailer, string destination, uint256 dispatchDate, bool exists)",

    "function getShipment(bytes32 shipmentId) view returns (bytes32 shipmentId, bytes32 cheeseId, address distributor, address retailer, string destination, uint256 dispatchDate, bool exists)"
];

// RETAIL
export const RETAIL_ABI = [
    "function distribution() view returns (address)",
    "function roleManager() view returns (address)",

    "function confirmReceipt(bytes32 shipmentId, uint256 quantity)",

    "function updateAvailability(bytes32 shipmentId, bool available)",

    "function retailRecords(bytes32 shipmentId) view returns (bytes32 shipmentId, bytes32 cheeseId, address retailer, uint256 quantityReceived, bool available, bool received)",

    "function getRetailRecord(bytes32 shipmentId) view returns (bytes32 shipmentId, bytes32 cheeseId, address retailer, uint256 quantityReceived, bool available, bool received)"
];
