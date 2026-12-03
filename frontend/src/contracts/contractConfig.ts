import MilkBatch from "./MilkBatch.json";
import RoleManager from "./RoleManager.json";
import CheeseProduction from "./CheeseProduction.json";
import Distribution from "./Distribution.json";
import Retail from "./Retail.json";

export const SEPOLIA_CHAIN_ID = 11155111;

// Contract addresses deployed on Sepolia
export const MILK_BATCH_ADDRESS =
    "0x28c6511B0d196C3BF151c26210845365787592A2";

export const ROLE_MANAGER_ADDRESS =
    "0xa8667b8165FdEC79708BFb2A28Ef9c30bc313F24";

export const CHEESE_PRODUCTION_ADDRESS =
    "0x93848E710D2e05311B6c8dC1F83DFb36B8793396";

export const DISTRIBUTION_ADDRESS =
    "0x3E974C81167Daa8a198c6E32bEdc3a186A92e905";

export const RETAIL_ADDRESS =
    "0xa9e1491FCEc1A59c8811C26083846fA382f8F6de";

// Contract ABIs
export const MILK_BATCH_ABI = MilkBatch.abi;
export const ROLE_MANAGER_ABI = RoleManager.abi;
export const CHEESE_PRODUCTION_ABI = CheeseProduction.abi;
export const DISTRIBUTION_ABI = Distribution.abi;
export const RETAIL_ABI = Retail.abi;
