"""PyTorch side of the data pipeline: transforms, Dataset and DataLoaders."""
import torch
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms

from . import preprocessing as prep


def make_eval_transform(mean=prep.IMAGENET_MEAN, std=prep.IMAGENET_STD):
    """Validation, test and real-world use: NO randomness."""
    return transforms.Compose([transforms.ToTensor(), transforms.Normalize(mean, std)])


def make_train_transform(mean=prep.IMAGENET_MEAN, std=prep.IMAGENET_STD):
    """Training only: mild random changes. Skin photos have no fixed 'up', so flips/rotations are safe.
    Brightness/contrast stay mild because colour carries diagnostic information."""
    return transforms.Compose([
        transforms.RandomHorizontalFlip(),
        transforms.RandomVerticalFlip(),
        transforms.RandomRotation(20),
        transforms.ColorJitter(brightness=0.15, contrast=0.15),
        transforms.ToTensor(),
        transforms.Normalize(mean, std),
    ])


class SkinDataset(Dataset):
    """Item i = (image tensor, label number). Uses the in-memory cache when given, otherwise reads the file."""

    def __init__(self, table, transform, cache=None, size=prep.IMAGE_SIZE):
        self.paths = table["path"].tolist()
        self.labels = table["label_idx"].tolist()
        self.transform, self.cache, self.size = transform, cache, size

    def __len__(self):
        return len(self.paths)

    def __getitem__(self, i):
        path = self.paths[i]
        image = self.cache[path] if self.cache is not None and path in self.cache else prep.load_and_prepare(path, self.size)
        return self.transform(image), int(self.labels[i])


def make_train_val_loaders(train_df, val_df, cache, batch_size, seed, size=prep.IMAGE_SIZE):
    """Only training and validation data are available to model training. The test set is never passed here."""
    generator = torch.Generator()
    generator.manual_seed(seed)  # makes the shuffling order repeatable
    train_loader = DataLoader(SkinDataset(train_df, make_train_transform(), cache, size), batch_size=batch_size,
                              shuffle=True, num_workers=0, generator=generator)
    val_loader = DataLoader(SkinDataset(val_df, make_eval_transform(), cache, size), batch_size=batch_size,
                            shuffle=False, num_workers=0)
    return train_loader, val_loader


def make_eval_loader(table, cache=None, batch_size=32, mean=prep.IMAGENET_MEAN, std=prep.IMAGENET_STD,
                     size=prep.IMAGE_SIZE):
    """A loader without augmentation, for validation checks and for the final test evaluation."""
    return DataLoader(SkinDataset(table, make_eval_transform(mean, std), cache, size), batch_size=batch_size,
                      shuffle=False, num_workers=0)
