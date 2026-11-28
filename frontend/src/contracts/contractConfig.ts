import MilkBatch from "./MilkBatch.json";
import RoleManager from "./RoleManager.json";
import CheeseProduction from "./CheeseProduction.json";
import Distribution from "./Distribution.json";
import Retail from "./Retail.json";

export const SEPOLIA_CHAIN_ID = "11155111";

// Contract addresses deployed on Sepolia
export const MILK_BATCH_ADDRESS =
    "0x0dC869220cD0a8cd496556631912d43dFC264528";

export const ROLE_MANAGER_ADDRESS =
    "0x139BD5fCa7d9180Ca8FacC03f5eC685Cc30c9425";

export const CHEESE_PRODUCTION_ADDRESS =
    "0x7665be6be9785bfeBDD3D69Ab3d8846BbcD54A93";

export const DISTRIBUTION_ADDRESS =
    "0x3C82b94F9920B20e620eE4EFCD5e4783A8917224";

export const RETAIL_ADDRESS =
    "0xd619203FFD16804Aa0548B9c22A427dDBC2138Cd";

// Contract ABIs
export const MILK_BATCH_ABI = MilkBatch.abi;
export const ROLE_MANAGER_ABI = RoleManager.abi;
export const CHEESE_PRODUCTION_ABI = CheeseProduction.abi;
export const DISTRIBUTION_ABI = Distribution.abi;
export const RETAIL_ABI = Retail.abi;
